-- Delegated credit decisions do not fund loans or write wallet balances.
create table public.staff_loan_decisions(
 id uuid primary key,
 organization_id uuid not null references public.organizations(id) on delete cascade,
 loan_id uuid not null references public.loans(id) on delete cascade,
 staff_id uuid not null references public.cooperative_users(id),
 staff_name text not null,
 staff_role text not null check(staff_role in ('admin','loan_officer')),
 action text not null check(action in ('approve','reject')),
 notes text not null check(length(notes) between 10 and 1000),
 created_at timestamptz not null default now()
);
create index staff_loan_decisions_loan_idx on public.staff_loan_decisions(organization_id,loan_id,created_at desc);
create index staff_loan_decisions_author_idx on public.staff_loan_decisions(organization_id,staff_id,created_at desc);
alter table public.staff_loan_decisions enable row level security;
revoke all on public.staff_loan_decisions from public,anon,authenticated;
grant all on public.staff_loan_decisions to service_role;

create or replace function public.log_loan_status_change()
returns trigger language plpgsql set search_path='' as $$
declare context jsonb := '{}'; actor_id uuid; actor_name text; attributed boolean:=false; staff_attributed boolean:=false;
begin
 if old.status is not distinct from new.status then return new;end if;
 begin context:=coalesce(nullif(current_setting('trustcoop.loan_review',true),''),'{}')::jsonb;actor_id:=nullif(context->>'actor_user_id','')::uuid;
 exception when invalid_text_representation then context:='{}';actor_id:=null;end;
 if context->>'loan_id'=new.id::text and context->>'organization_id'=new.organization_id::text and actor_id is not null then
  select a.full_name into actor_name from public.organization_admins a where a.organization_id=new.organization_id and a.user_id=actor_id and a.status='active';attributed:=found;
  if not attributed and context->>'staff_id' is not null then
   select s.full_name into actor_name from public.cooperative_users s where s.id::text=context->>'staff_id' and s.organization_id=new.organization_id and s.user_id=actor_id and s.status='active' and s.role in ('admin','loan_officer') and coalesce(s.permissions->>'session_version','')=context->>'staff_version' and not coalesce((s.permissions->>'retired')::boolean,false) and not coalesce(s.is_primary_admin,false);
   staff_attributed:=found;attributed:=found;
  end if;
 end if;
 insert into public.loan_status_history(loan_id,organization_id,old_status,new_status,changed_by,changed_by_type,changed_by_name,notes,metadata)
 values(new.id,new.organization_id,old.status,new.status,null,case when staff_attributed then 'staff' when attributed then 'admin' else 'system' end,case when attributed then actor_name else null end,case when attributed then left(context->>'notes',1000) else null end,case when attributed then jsonb_build_object('actor_user_id',actor_id,'staff_id',context->>'staff_id','source',case when staff_attributed then 'staff_loan_decision' else 'cooperative_owner_review' end) else '{}'::jsonb end);
 return new;
end $$;

create function public.decide_staff_loan(p_id uuid,p_org uuid,p_staff uuid,p_version text,p_loan uuid,p_action text,p_notes text,p_expected_updated timestamptz,p_meta jsonb default '{}')
returns jsonb language plpgsql security invoker set search_path='' as $$
declare s public.cooperative_users; o public.organizations; l public.loans; prior public.staff_loan_decisions; outcome text; position integer; owners integer; previous_context text;
begin
 select * into o from public.organizations where id=p_org for update;
 if not found or o.status not in ('active','approved') or o.subscription_status<>'active' or o.subscription_end_date is null or o.subscription_end_date<=now() or o.subscription_plan not in ('standard_monthly','standard_annual','premium_monthly','premium_annual') then raise exception 'Active Standard or Premium subscription required';end if;
 select * into s from public.cooperative_users where id=p_staff and organization_id=p_org for update;
 if not found or s.user_id is null or s.status<>'active' or s.role not in ('admin','loan_officer') or coalesce(s.is_primary_admin,false) or coalesce((s.permissions->>'retired')::boolean,false) or coalesce(s.permissions->>'session_version','')<>p_version then raise exception 'Staff access changed. Sign in again.';end if;
 if exists(select 1 from public.organization_admins a where a.organization_id=p_org and a.user_id=s.user_id and a.status='active') then raise exception 'Use the cooperative owner dashboard';end if;
 if o.subscription_plan in ('standard_monthly','standard_annual') then
  select count(distinct a.user_id) into owners from public.organization_admins a where a.organization_id=p_org and a.status='active';
  select allocated.n into position from (select c.id,row_number() over(order by c.created_at,c.id) n from public.cooperative_users c where c.organization_id=p_org and not coalesce(c.is_primary_admin,false) and not coalesce((c.permissions->>'retired')::boolean,false) and not exists(select 1 from public.organization_admins a where a.organization_id=p_org and a.user_id=c.user_id and a.status='active')) allocated where allocated.id=s.id;
  if position is null or position>greatest(0,5-owners) then raise exception 'Your staff seat is outside the current plan allocation';end if;
 end if;
 if p_id is null or p_action is null or p_action not in ('approve','reject') or p_notes is null or length(trim(p_notes)) not between 10 and 1000 then raise exception 'Choose a decision and provide review notes';end if;
 select * into prior from public.staff_loan_decisions where id=p_id;
 if found then
  if prior.organization_id<>p_org or prior.staff_id<>p_staff or prior.loan_id<>p_loan or prior.action<>p_action or prior.notes<>trim(p_notes) then raise exception 'Decision retry does not match';end if;
  return jsonb_build_object('success',true,'status',case when prior.action='approve' then 'approved' else 'rejected' end,'replayed',true,'member_id',(select member_id from public.loans where id=p_loan and organization_id=p_org));
 end if;
 select * into l from public.loans where id=p_loan and organization_id=p_org for update;
 if not found then raise exception 'Loan not found';end if;
 if l.status<>'pending' then raise exception 'This loan has already been reviewed. Refresh the queue.';end if;
 if p_expected_updated is null or coalesce(l.updated_at,l.created_at) is distinct from p_expected_updated then raise exception 'Loan details changed. Reload and review the request again.';end if;
 if p_action='approve' and (l.loan_amount<=0 or l.interest_rate<0 or l.duration_months<=0 or l.total_amount<l.loan_amount or l.monthly_payment<=0) then raise exception 'Recorded loan terms need cooperative owner review';end if;
 perform 1 from public.members m where m.id=l.member_id and m.organization_id=p_org and m.status in ('active','approved');
 if not found then raise exception 'Active cooperative member required';end if;
 outcome:=case when p_action='approve' then 'approved' else 'rejected' end;
 insert into public.staff_loan_decisions(id,organization_id,loan_id,staff_id,staff_name,staff_role,action,notes) values(p_id,p_org,p_loan,s.id,s.full_name,s.role,p_action,trim(p_notes));
 previous_context:=current_setting('trustcoop.loan_review',true);
 perform set_config('trustcoop.loan_review',jsonb_build_object('actor_user_id',s.user_id,'staff_id',s.id,'staff_version',p_version,'loan_id',l.id,'organization_id',p_org,'notes',trim(p_notes))::text,true);
 update public.loans set status=outcome,approval_date=case when p_action='approve' then now() else null end,rejection_reason=case when p_action='reject' then trim(p_notes) else null end,reviewed_by=s.id,reviewed_at=now(),updated_at=now() where id=l.id;
 perform set_config('trustcoop.loan_review',coalesce(previous_context,''),true);
 insert into public.admin_access_events(organization_id,user_id,actor_kind,actor_email,event,outcome,ip_address,ip_source,user_agent,details)
 values(p_org,s.user_id,'cooperative',s.email,'staff.loan_'||p_action,'success',nullif(p_meta->>'ip_address','')::inet,coalesce(p_meta->>'ip_source','unavailable'),p_meta->>'user_agent',jsonb_build_object('staff_id',s.id,'role',s.role,'loan_id',l.id,'decision_id',p_id,'notes',trim(p_notes)));
 insert into public.notifications(organization_id,member_id,notification_type,title,message,is_read,related_entity_type,related_entity_id)
 values(p_org,l.member_id,'loan_decision','Loan '||outcome,case when p_action='approve' then 'Your loan is approved and awaiting cooperative funding review. Funds have not been disbursed.' else 'Your loan application was declined. Reason: '||trim(p_notes) end,false,'loan',l.id);
 if p_action='approve' then insert into public.notifications(organization_id,notification_type,title,message,is_read,related_entity_type,related_entity_id) values(p_org,'loan_funding_review','Approved loan awaiting funding review',s.full_name||' approved a loan. Open Applications to review the approved request and funding arrangements.',false,'loan',l.id);end if;
 return jsonb_build_object('success',true,'status',outcome,'replayed',false,'member_id',l.member_id);
end $$;
revoke all on function public.decide_staff_loan(uuid,uuid,uuid,text,uuid,text,text,timestamptz,jsonb) from public,anon,authenticated;
grant execute on function public.decide_staff_loan(uuid,uuid,uuid,text,uuid,text,text,timestamptz,jsonb) to service_role;
