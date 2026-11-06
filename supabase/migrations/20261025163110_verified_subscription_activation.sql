-- Verified checkout mode is retained on invoices; successful testing payments exercise the full plan flow.
-- No historical invoices or account entitlements are automatically rewritten.
create or replace function public.settle_existing_cooperative_subscription(p_reference text,p_provider text,p_amount bigint,p_currency text,p_mode text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare i public.cooperative_subscription_invoices%rowtype; o public.organizations%rowtype; usage record; v_result jsonb; live_term boolean; starts timestamptz; ends timestamptz; scheduled boolean;
begin
 select * into i from public.cooperative_subscription_invoices where reference=p_reference;
 if not found then raise exception 'Unknown subscription invoice';end if;
 -- All subscription payments for one organization serialize on its row.
 select * into o from public.organizations where id=i.organization_id for update;
 select * into i from public.cooperative_subscription_invoices where reference=p_reference for update;
 if i.amount_kobo is distinct from p_amount or p_currency is distinct from 'NGN' or i.mode is distinct from p_mode or nullif(p_provider,'') is null then raise exception 'Payment does not match invoice';end if;
 if i.provider_id is not null and i.provider_id<>p_provider then raise exception 'Provider identity mismatch';end if;
 if i.purpose<>'subscription' then raise exception 'Registration payments require the registration review flow';end if;
 if i.status in ('completed','scheduled') or (i.status='test' and (i.effective_end is not null or coalesce((i.result->>'applied')::boolean,false))) then return i.result||jsonb_build_object('replayed',true);end if;
 if i.status='test' and (i.provider_id is null or i.paid_at is null) then raise exception 'Earlier payment verification is incomplete';end if;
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
 v_result:=jsonb_build_object('success',true,'applied',true,'mode',p_mode,'test',p_mode='test','scheduled',scheduled,'plan',i.target_plan,'effectiveStart',starts,'endDate',ends,'message',case when scheduled then 'Payment verified. Your lower plan will begin after the current paid term.' else 'Payment verified. Your subscription is active and remaining paid time has been preserved.' end);
 update public.cooperative_subscription_invoices set status=case when scheduled then 'scheduled' else 'completed' end,provider_id=p_provider,paid_at=coalesce(i.paid_at,now()),effective_start=starts,effective_end=ends,result=v_result where id=i.id;
 insert into public.subscription_change_history(organization_id,old_plan,new_plan,change_type,requested_by,status,amount,payment_reference,payment_method,old_end_date,new_end_date,processed_at,notes)values(o.id,o.subscription_plan,i.target_plan,i.change_type,i.created_by,'completed',i.amount_kobo::numeric/100,p_reference,'paystack',o.subscription_end_date,ends,now(),case when scheduled then 'Verified payment; downgrade takes effect after current term' else 'Verified Paystack payment; remaining term preserved' end);
 insert into public.admin_access_events(user_id,organization_id,actor_kind,event,outcome,details)values(i.created_by,o.id,'cooperative',case when scheduled then 'subscription.downgrade_scheduled' else 'subscription.payment_activated' end,'success',jsonb_build_object('old_plan',i.old_plan,'new_plan',i.target_plan,'reference',p_reference,'amount_kobo',i.amount_kobo,'mode',p_mode,'effective_start',starts));
 return v_result;
end $$;

create or replace function public.settle_cooperative_subscription(p_reference text,p_provider text,p_amount bigint,p_currency text,p_mode text) returns jsonb language plpgsql security invoker set search_path='' as $$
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
  v_result:=jsonb_build_object('success',true,'test',true,'awaitingApproval',true,'message','Payment verified. Your cooperative is awaiting background checks and administrator approval.');
 elsif o.status<>'pending' or o.subscription_plan<>i.target_plan then
  v_result:=jsonb_build_object('success',true,'reviewRequired',true,'message','Payment received. The application changed during checkout. Contact support; do not pay again.');
 else
  v_result:=jsonb_build_object('success',true,'awaitingApproval',true,'message','Payment successful. Your cooperative is awaiting background checks and administrator approval. Your paid term starts when approved.');
 end if;
 update public.cooperative_subscription_invoices set status=case when p_mode='test' then 'test' when coalesce((v_result->>'reviewRequired')::boolean,false) then 'review_required' else 'completed' end,provider_id=p_provider,paid_at=now(),result=v_result where id=i.id;
 insert into public.admin_access_events(organization_id,user_id,actor_kind,event,outcome,details) values(o.id,i.created_by,'cooperative',case when p_mode='test' then 'registration.test_payment_verified' else 'registration.payment_verified' end,'success',jsonb_build_object('reference',p_reference,'amount_kobo',i.amount_kobo,'mode',p_mode));
 return v_result;
end $$;

-- The five-argument function remains the live-only approval contract. The application
-- chooses this explicit mode from its server billing configuration, never request JSON.
create function public.review_cooperative_registration(p_org uuid,p_actor uuid,p_approve boolean,p_notes text,p_metadata jsonb,p_payment_mode text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare o public.organizations; i public.cooperative_subscription_invoices; actor_email text; starts timestamptz:=now();
begin
 if p_approve is null then raise exception 'Record a valid approval decision';end if;
 if p_payment_mode not in ('live','test') or p_payment_mode is null then raise exception 'Invalid billing mode';end if;
 if p_payment_mode='live' or not p_approve then return public.review_cooperative_registration(p_org,p_actor,p_approve,p_notes,p_metadata);end if;
 if p_notes is null or length(trim(p_notes)) not between 10 and 2000 then raise exception 'Record the background check decision and reason (10–2000 characters)';end if;
 select u.email into actor_email from public.super_admins s join auth.users u on u.id=s.user_id where s.user_id=p_actor and s.status='active';
 if not found then raise exception 'Active platform administrator required';end if;
 select * into o from public.organizations where id=p_org for update;
 if not found then raise exception 'Cooperative not found';end if;
 if o.subscription_plan='trial' then return public.review_cooperative_registration(p_org,p_actor,p_approve,p_notes,p_metadata);end if;
 if o.status<>'pending' then raise exception 'This registration has already been reviewed';end if;
 select * into i from public.cooperative_subscription_invoices where organization_id=p_org and purpose='registration' and mode='test' and status='test' and paid_at is not null and provider_id is not null and target_plan=o.subscription_plan order by paid_at desc limit 1 for update;
 if not found then raise exception 'A verified registration payment is required before approval';end if;
 update public.organizations set status='active',subscription_status='active',subscription_start_date=starts,subscription_end_date=starts+make_interval(days=>i.duration_days),approved_at=starts,approved_by=p_actor::text,updated_at=starts where id=p_org returning * into o;
 update public.cooperative_subscription_invoices set effective_start=starts,effective_end=o.subscription_end_date,result=result||jsonb_build_object('approved',true,'awaitingApproval',false,'effectiveStart',starts,'endDate',o.subscription_end_date,'message','Background review approved. Your subscription is active.') where id=i.id;
 insert into public.admin_access_events(user_id,actor_email,organization_id,actor_kind,event,outcome,ip_address,ip_source,user_agent,details) values(p_actor,actor_email,p_org,'platform','cooperative.approved','success',nullif(p_metadata->>'ip_address','')::inet,coalesce(p_metadata->>'ip_source','unavailable'),p_metadata->>'user_agent',jsonb_build_object('notes',trim(p_notes),'payment_reference',i.reference,'mode','test'));
 return jsonb_build_object('success',true,'organization',to_jsonb(o),'refundReviewRequired',false);
end $$;
revoke all on function public.settle_existing_cooperative_subscription(text,text,bigint,text,text),public.review_cooperative_registration(uuid,uuid,boolean,text,jsonb,text) from public,anon,authenticated;
grant execute on function public.settle_existing_cooperative_subscription(text,text,bigint,text,text),public.review_cooperative_registration(uuid,uuid,boolean,text,jsonb,text) to service_role;
notify pgrst, 'reload schema';
