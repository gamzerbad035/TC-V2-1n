create or replace function public.log_loan_status_change()
returns trigger language plpgsql set search_path = '' as $function$
declare context jsonb := '{}'::jsonb; actor_id uuid; actor_name text; attributed boolean := false;
begin
 if old.status is not distinct from new.status then return new; end if;
 begin
  context := coalesce(nullif(current_setting('trustcoop.loan_review',true),''),'{}')::jsonb;
  actor_id := nullif(context->>'actor_user_id','')::uuid;
 exception when invalid_text_representation then context := '{}'::jsonb; actor_id := null;
 end;
 if context->>'loan_id'=new.id::text and context->>'organization_id'=new.organization_id::text and actor_id is not null then
  select a.full_name into actor_name from public.organization_admins a
   where a.organization_id=new.organization_id and a.user_id=actor_id and a.status='active';
  attributed := found;
 end if;
 insert into public.loan_status_history(loan_id,organization_id,old_status,new_status,changed_by,changed_by_type,changed_by_name,notes,metadata)
 values(new.id,new.organization_id,old.status,new.status,null,
  case when attributed then 'admin' else 'system' end,
  case when attributed then actor_name else null end,
  case when attributed then left(context->>'notes',1000) else null end,
  case when attributed then jsonb_build_object('actor_user_id',actor_id,'source','cooperative_owner_review') else '{}'::jsonb end);
 return new;
end $function$;

create or replace function public.decide_cooperative_loan(p_org uuid,p_loan uuid,p_actor uuid,p_action text,p_notes text)
returns jsonb language plpgsql set search_path = '' as $function$
declare l public.loans%rowtype; outcome text; previous_context text;
begin
 if p_action is null or p_action not in ('approve','reject') then raise exception 'Invalid loan decision';end if;
 if length(coalesce(p_notes,''))>1000 then raise exception 'Review notes must be at most 1000 characters';end if;
 if p_action='reject' and length(btrim(coalesce(p_notes,'')))=0 then raise exception 'Provide a reason for rejection';end if;
 perform 1 from public.organization_admins a where a.organization_id=p_org and a.user_id=p_actor and a.status='active' for share;
 if not found then raise exception 'Active cooperative owner review required';end if;
 perform 1 from public.organizations o where o.id=p_org and o.status in ('active','approved')
  and o.subscription_status in ('active','trial') and o.subscription_end_date>now() for share;
 if not found then raise exception 'Active cooperative subscription required';end if;
 select * into l from public.loans where id=p_loan and organization_id=p_org for update;
 if not found then raise exception 'Loan not found';end if;
 outcome := case when p_action='approve' then 'approved' else 'rejected' end;
 if l.status=outcome then return jsonb_build_object('success',true,'status',outcome,'replayed',true);end if;
 if l.status<>'pending' then raise exception 'Only pending loans can be reviewed';end if;
 previous_context := current_setting('trustcoop.loan_review',true);
 perform set_config('trustcoop.loan_review',jsonb_build_object('actor_user_id',p_actor,'loan_id',l.id,'organization_id',p_org,'notes',btrim(coalesce(p_notes,'')))::text,true);
 update public.loans set status=outcome,approval_date=case when p_action='approve' then now() else null end,
  rejection_reason=case when p_action='reject' then btrim(p_notes) else null end,reviewed_at=now(),updated_at=now() where id=l.id;
 perform set_config('trustcoop.loan_review',coalesce(previous_context,''),true);
 return jsonb_build_object('success',true,'status',outcome);
end $function$;
