create table public.staff_loan_assessments(
 id uuid primary key,
 organization_id uuid not null references public.organizations(id) on delete cascade,
 loan_id uuid not null references public.loans(id) on delete cascade,
 staff_id uuid not null references public.cooperative_users(id),
 staff_name text not null,
 staff_role text not null check(staff_role in ('admin','loan_officer')),
 recommendation text not null check(recommendation in ('approve','reject','more_information')),
 notes text not null check(length(notes) between 10 and 1000),
 created_at timestamptz not null default now()
);
create index staff_assessment_loan on public.staff_loan_assessments(organization_id,loan_id,created_at desc);
create index staff_assessment_author on public.staff_loan_assessments(organization_id,staff_id,created_at desc);
alter table public.staff_loan_assessments enable row level security;
revoke all on public.staff_loan_assessments from public,anon,authenticated;
grant all on public.staff_loan_assessments to service_role;
create function public.submit_staff_loan_assessment(p_id uuid,p_org uuid,p_staff uuid,p_version text,p_loan uuid,p_recommendation text,p_notes text,p_meta jsonb default '{}') returns jsonb language plpgsql security invoker set search_path='' as $$
declare s public.cooperative_users; l public.loans; old public.staff_loan_assessments; begin
 select * into s from public.cooperative_users where id=p_staff and organization_id=p_org for update;
 if s.id is null or s.status<>'active' or s.role not in ('admin','loan_officer') or s.is_primary_admin or coalesce((s.permissions->>'retired')::boolean,false) or coalesce(s.permissions->>'session_version','')<>p_version then raise exception 'Staff access changed. Sign in again.'; end if;
 if p_id is null or p_recommendation not in ('approve','reject','more_information') or length(trim(p_notes)) not between 10 and 1000 then raise exception 'Invalid assessment'; end if;
 select * into old from public.staff_loan_assessments where id=p_id;
 if old.id is not null then
  if old.organization_id<>p_org or old.staff_id<>p_staff or old.loan_id<>p_loan or old.recommendation<>p_recommendation or old.notes<>trim(p_notes) then raise exception 'Assessment retry does not match'; end if;
  return jsonb_build_object('id',old.id,'replayed',true);
 end if;
 select * into l from public.loans where id=p_loan and organization_id=p_org for update;
 if l.id is null then raise exception 'Loan not found'; end if;
 if l.status<>'pending' then raise exception 'This loan is no longer pending review. Refresh the loan list.'; end if;
 insert into public.staff_loan_assessments(id,organization_id,loan_id,staff_id,staff_name,staff_role,recommendation,notes) values(p_id,p_org,p_loan,p_staff,s.full_name,s.role,p_recommendation,trim(p_notes));
 insert into public.admin_access_events(organization_id,user_id,actor_kind,actor_email,event,outcome,ip_address,ip_source,user_agent,details)
 values(p_org,s.user_id,'cooperative',s.email,'staff.loan_recommendation','info',nullif(p_meta->>'ip_address','')::inet,coalesce(p_meta->>'ip_source','unavailable'),p_meta->>'user_agent',jsonb_build_object('staff_id',s.id,'role',s.role,'staff_name',s.full_name,'loan_id',l.id,'assessment_id',p_id,'recommendation',p_recommendation,'notes',trim(p_notes)));
 return jsonb_build_object('id',p_id,'replayed',false);
end; $$;
revoke all on function public.submit_staff_loan_assessment(uuid,uuid,uuid,text,uuid,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.submit_staff_loan_assessment(uuid,uuid,uuid,text,uuid,text,text,jsonb) to service_role;
