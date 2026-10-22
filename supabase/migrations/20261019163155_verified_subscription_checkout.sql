alter table public.organizations add column scheduled_subscription_plan text,add column scheduled_subscription_start timestamptz,add column scheduled_subscription_end timestamptz;
create table public.cooperative_subscription_invoices (
 id uuid primary key, organization_id uuid not null references public.organizations(id), created_by uuid not null,
 reference text not null unique, target_plan text not null, old_plan text not null, old_status text, old_end_date timestamptz,
 amount_kobo bigint not null check(amount_kobo>0), duration_days integer not null check(duration_days in (30,365)),
 max_members integer, max_admins integer, change_type text not null check(change_type in ('upgrade','downgrade','renewal')),
 mode text not null check(mode in ('test','live')), status text not null default 'draft' check(status in ('draft','pending','completed','scheduled','test','review_required')),
 effective_start timestamptz, effective_end timestamptz, authorization_url text, provider_id text unique, result jsonb,
 expires_at timestamptz not null default now()+interval '15 minutes', created_at timestamptz not null default now(), paid_at timestamptz
);
alter table public.cooperative_subscription_invoices enable row level security;
revoke all on public.cooperative_subscription_invoices from public,anon,authenticated;
grant all on public.cooperative_subscription_invoices to service_role;
create index subscription_invoices_org_idx on public.cooperative_subscription_invoices(organization_id,created_at desc);
create function public.cooperative_member_usage(p_org uuid default null) returns table(organization_id uuid,total_members bigint,active_members bigint,pending_members bigint,suspended_members bigint,rejected_members bigint,other_members bigint,admin_count bigint)
language sql stable security invoker set search_path='' as $$
 select o.id,count(m.id),count(m.id)filter(where m.status in ('active','approved')),count(m.id)filter(where m.status='pending'),count(m.id)filter(where m.status='suspended'),count(m.id)filter(where m.status='rejected'),count(m.id)filter(where m.status not in ('active','approved','pending','suspended','rejected')),
 (select count(distinct a.uid) from (select coalesce(a.user_id,a.id)::text uid from public.organization_admins a where a.organization_id=o.id and a.status='active' union all select coalesce(u.user_id,u.id)::text uid from public.cooperative_users u where u.organization_id=o.id and u.status='active')a)
 from public.organizations o left join public.members m on m.organization_id=o.id where p_org is null or o.id=p_org group by o.id;
$$;
create function public.activate_due_cooperative_subscription(p_org uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare o public.organizations%rowtype;
begin
 select * into o from public.organizations where id=p_org for update;
 if o.scheduled_subscription_plan is not null and o.scheduled_subscription_start<=now() then
  update public.organizations set subscription_plan=o.scheduled_subscription_plan,subscription_start_date=o.scheduled_subscription_start,subscription_end_date=o.scheduled_subscription_end,subscription_status=case when o.scheduled_subscription_end>now() then 'active' else 'expired' end,scheduled_subscription_plan=null,scheduled_subscription_start=null,scheduled_subscription_end=null,updated_at=now() where id=p_org returning * into o;
  update public.cooperative_subscription_invoices set status='completed' where organization_id=p_org and status='scheduled' and effective_start<=now();
  insert into public.admin_access_events(organization_id,actor_kind,event,outcome,details)values(p_org,'cooperative','subscription.downgrade_activated','info',jsonb_build_object('plan',o.subscription_plan));
 end if;
 return to_jsonb(o);
end $$;
create function public.settle_cooperative_subscription(p_reference text,p_provider text,p_amount bigint,p_currency text,p_mode text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare i public.cooperative_subscription_invoices%rowtype; o public.organizations%rowtype; usage record; v_result jsonb; live_term boolean; starts timestamptz; ends timestamptz; scheduled boolean;
begin
 select * into i from public.cooperative_subscription_invoices where reference=p_reference;
 if not found then raise exception 'Unknown subscription invoice';end if;
 -- All subscription payments for one organization serialize on its row.
 select * into o from public.organizations where id=i.organization_id for update;
 select * into i from public.cooperative_subscription_invoices where reference=p_reference for update;
 if i.amount_kobo is distinct from p_amount or p_currency is distinct from 'NGN' or i.mode is distinct from p_mode or p_provider is null then raise exception 'Payment does not match invoice';end if;
 if i.provider_id is not null and i.provider_id<>p_provider then raise exception 'Provider identity mismatch';end if;
 if i.status in ('completed','scheduled','test') then return i.result||jsonb_build_object('replayed',true);end if;
 if p_mode='test' then
  v_result:=jsonb_build_object('success',true,'test',true,'message','Test payment verified. Your real subscription has not changed.');
  update public.cooperative_subscription_invoices set status='test',provider_id=p_provider,paid_at=now(),result=v_result where id=i.id;return v_result;
 end if;
 select * into usage from public.cooperative_member_usage(i.organization_id);
 if o.status not in ('active','approved') or o.subscription_plan<>i.old_plan or o.subscription_status is distinct from i.old_status or o.subscription_end_date is distinct from i.old_end_date or o.scheduled_subscription_plan is not null or (i.max_members is not null and usage.total_members>i.max_members) or (i.max_admins is not null and usage.admin_count>i.max_admins) then
  v_result:=jsonb_build_object('success',true,'reviewRequired',true,'message','Payment received. Your subscription or usage changed during checkout. Contact support to reconcile this payment; do not pay again.');
  update public.cooperative_subscription_invoices set status='review_required',provider_id=p_provider,paid_at=now(),result=v_result where id=i.id;
  return v_result;
 end if;
 live_term:=o.subscription_status in ('active','trial') and o.subscription_end_date>now();
 scheduled:=i.change_type='downgrade' and live_term;
 starts:=case when scheduled then o.subscription_end_date else now() end;
 ends:=(case when live_term then o.subscription_end_date else now() end)+make_interval(days=>i.duration_days);
 if scheduled then
  update public.organizations set scheduled_subscription_plan=i.target_plan,scheduled_subscription_start=starts,scheduled_subscription_end=ends,updated_at=now() where id=o.id;
 else
  update public.organizations set subscription_plan=i.target_plan,subscription_status='active',subscription_start_date=case when i.target_plan=o.subscription_plan and live_term then o.subscription_start_date else starts end,subscription_end_date=ends,updated_at=now() where id=o.id;
 end if;
 v_result:=jsonb_build_object('success',true,'scheduled',scheduled,'plan',i.target_plan,'effectiveStart',starts,'endDate',ends,'message',case when scheduled then 'Payment verified. Your lower plan will begin after the current paid term.' else 'Payment verified. Your subscription is active and remaining paid time has been preserved.' end);
 update public.cooperative_subscription_invoices set status=case when scheduled then 'scheduled' else 'completed' end,provider_id=p_provider,paid_at=now(),effective_start=starts,effective_end=ends,result=v_result where id=i.id;
 insert into public.subscription_change_history(organization_id,old_plan,new_plan,change_type,requested_by,status,amount,payment_reference,payment_method,old_end_date,new_end_date,processed_at,notes)values(o.id,o.subscription_plan,i.target_plan,i.change_type,i.created_by,'completed',i.amount_kobo::numeric/100,p_reference,'paystack',o.subscription_end_date,ends,now(),case when scheduled then 'Verified payment; downgrade takes effect after current term' else 'Verified Paystack payment; remaining term preserved' end);
 insert into public.admin_access_events(user_id,organization_id,actor_kind,event,outcome,details)values(i.created_by,o.id,'cooperative',case when scheduled then 'subscription.downgrade_scheduled' else 'subscription.payment_activated' end,'success',jsonb_build_object('old_plan',i.old_plan,'new_plan',i.target_plan,'reference',p_reference,'amount_kobo',i.amount_kobo,'effective_start',starts));
 return v_result;
end $$;
revoke all on function public.cooperative_member_usage(uuid),public.activate_due_cooperative_subscription(uuid),public.settle_cooperative_subscription(text,text,bigint,text,text) from public,anon,authenticated;
grant execute on function public.cooperative_member_usage(uuid),public.activate_due_cooperative_subscription(uuid),public.settle_cooperative_subscription(text,text,bigint,text,text) to service_role;
-- Legacy table grants must not permit browser clients to bypass verified billing.
create function public.guard_subscription_terms() returns trigger language plpgsql security invoker set search_path='' as $$
declare claim_role text;
begin
 claim_role:=coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'role','');
 if claim_role='service_role' or (claim_role='' and current_user in ('postgres','supabase_admin','service_role')) then return new;end if;
 if tg_op='INSERT' then
  raise exception 'Subscription terms are server-managed';
 elsif row(new.subscription_plan,new.subscription_status,new.subscription_start_date,new.subscription_end_date,new.scheduled_subscription_plan,new.scheduled_subscription_start,new.scheduled_subscription_end) is distinct from row(old.subscription_plan,old.subscription_status,old.subscription_start_date,old.subscription_end_date,old.scheduled_subscription_plan,old.scheduled_subscription_start,old.scheduled_subscription_end) then raise exception 'Subscription terms are server-managed';end if;
 return new;
end $$;
revoke all on function public.guard_subscription_terms() from public,anon,authenticated;
create trigger guard_subscription_terms before insert or update on public.organizations for each row execute function public.guard_subscription_terms();
