alter table public.cooperative_subscription_invoices add column purpose text not null default 'subscription' check(purpose in ('subscription','registration'));
create table public.cooperative_onboarding_sessions (
 token_hash text primary key, organization_id uuid not null references public.organizations(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade, invoice_id uuid references public.cooperative_subscription_invoices(id) on delete set null,
 expires_at timestamptz not null default now()+interval '7 days', created_at timestamptz not null default now()
);
alter table public.cooperative_onboarding_sessions enable row level security;
revoke all on public.cooperative_onboarding_sessions from public,anon,authenticated;
grant all on public.cooperative_onboarding_sessions to service_role;
create index cooperative_onboarding_org_idx on public.cooperative_onboarding_sessions(organization_id);
-- Preserve the verified renewal/upgrade implementation for existing approved accounts.
alter function public.settle_cooperative_subscription(text,text,bigint,text,text) rename to settle_existing_cooperative_subscription;
create function public.settle_cooperative_subscription(p_reference text,p_provider text,p_amount bigint,p_currency text,p_mode text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare i public.cooperative_subscription_invoices%rowtype; o public.organizations%rowtype; v_result jsonb;
begin
 select * into i from public.cooperative_subscription_invoices where reference=p_reference;
 if not found then raise exception 'Unknown subscription invoice'; end if;
 if i.purpose<>'registration' then return public.settle_existing_cooperative_subscription(p_reference,p_provider,p_amount,p_currency,p_mode); end if;
 select * into o from public.organizations where id=i.organization_id for update;
 select * into i from public.cooperative_subscription_invoices where reference=p_reference for update;
 if i.amount_kobo is distinct from p_amount or p_currency is distinct from 'NGN' or i.mode is distinct from p_mode or nullif(p_provider,'') is null then raise exception 'Payment does not match invoice'; end if;
 if i.provider_id is not null and i.provider_id<>p_provider then raise exception 'Provider identity mismatch'; end if;
 if i.status in ('completed','test','review_required') then return i.result||jsonb_build_object('replayed',true); end if;
 if p_mode='test' then
  v_result:=jsonb_build_object('success',true,'test',true,'awaitingApproval',true,'message','Test payment verified. A live payment and background approval are required before account access.');
 elsif o.status<>'pending' or o.subscription_plan<>i.target_plan then
  v_result:=jsonb_build_object('success',true,'reviewRequired',true,'message','Payment received. The application changed during checkout. Contact support; do not pay again.');
 else
  v_result:=jsonb_build_object('success',true,'awaitingApproval',true,'message','Payment successful. Your cooperative is awaiting background checks and administrator approval. Your paid term starts when approved.');
 end if;
 update public.cooperative_subscription_invoices set status=case when p_mode='test' then 'test' when coalesce((v_result->>'reviewRequired')::boolean,false) then 'review_required' else 'completed' end,provider_id=p_provider,paid_at=now(),result=v_result where id=i.id;
 insert into public.admin_access_events(organization_id,user_id,actor_kind,event,outcome,details) values(o.id,i.created_by,'cooperative',case when p_mode='test' then 'registration.test_payment_verified' else 'registration.payment_verified' end,'success',jsonb_build_object('reference',p_reference,'amount_kobo',i.amount_kobo,'mode',p_mode));
 return v_result;
end $$;
create function public.review_cooperative_registration(p_org uuid,p_actor uuid,p_approve boolean,p_notes text,p_metadata jsonb default '{}') returns jsonb language plpgsql security invoker set search_path='' as $$
declare o public.organizations%rowtype; i public.cooperative_subscription_invoices%rowtype; actor_email text; v_ip public.admin_access_events.ip_address%type; duration integer; starts timestamptz:=now();
begin
 if p_approve is null or p_notes is null or length(btrim(p_notes))<10 or length(p_notes)>2000 then raise exception 'Record the background check decision and reason (10–2000 characters)'; end if;
 select u.email into actor_email from public.super_admins s join auth.users u on u.id=s.user_id where s.user_id=p_actor and s.status='active';
 if not found then raise exception 'Active platform administrator required'; end if;
 select * into o from public.organizations where id=p_org for update;
 if not found then raise exception 'Cooperative not found'; end if;
 if o.status<>'pending' then raise exception 'This registration has already been reviewed'; end if;
 select * into i from public.cooperative_subscription_invoices where organization_id=p_org and purpose='registration' and mode='live' and status='completed' and paid_at is not null and target_plan=o.subscription_plan order by paid_at desc limit 1 for update;
 if p_approve then
  if o.subscription_plan<>'trial' and i.id is null then raise exception 'A successful live registration payment is required before approval'; end if;
  duration:=case when o.subscription_plan='trial' then 7 else i.duration_days end;
  update public.organizations set status='active',subscription_status=case when o.subscription_plan='trial' then 'trial' else 'active' end,subscription_start_date=starts,subscription_end_date=starts+make_interval(days=>duration),approved_at=starts,approved_by=p_actor::text,updated_at=starts where id=p_org returning * into o;
  if i.id is not null then update public.cooperative_subscription_invoices set effective_start=o.subscription_start_date,effective_end=o.subscription_end_date,result=result||jsonb_build_object('approved',true,'awaitingApproval',false,'message','Background review approved. Your subscription is active.','effectiveStart',o.subscription_start_date,'endDate',o.subscription_end_date) where id=i.id; end if;
 else
  update public.organizations set status='rejected',rejection_reason=btrim(p_notes),rejected_by=p_actor::text,rejected_at=starts,updated_at=starts where id=p_org returning * into o;
 end if;
 v_ip:=nullif(p_metadata->>'ip_address','');
 insert into public.admin_access_events(user_id,actor_email,organization_id,actor_kind,event,outcome,ip_address,ip_source,user_agent,details) values(p_actor,actor_email,p_org,'platform',case when p_approve then 'cooperative.approved' else 'cooperative.rejected' end,'success',v_ip,coalesce(p_metadata->>'ip_source','unavailable'),p_metadata->>'user_agent',jsonb_build_object('notes',btrim(p_notes),'payment_reference',i.reference,'refund_review_required',not p_approve and i.id is not null));
 return jsonb_build_object('success',true,'organization',to_jsonb(o),'refundReviewRequired',not p_approve and i.id is not null);
end $$;
revoke all on function public.settle_cooperative_subscription(text,text,bigint,text,text),public.review_cooperative_registration(uuid,uuid,boolean,text,jsonb) from public,anon,authenticated;
grant execute on function public.settle_cooperative_subscription(text,text,bigint,text,text),public.review_cooperative_registration(uuid,uuid,boolean,text,jsonb) to service_role;
