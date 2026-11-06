-- Trial capacity is enforced for both owner-created and self-registered members.
-- Existing member records are preserved; this only guards new allocations.
create function public.enforce_trial_member_capacity() returns trigger language plpgsql security invoker set search_path='' as $$
declare plan text;begin
 if tg_op='UPDATE' and new.organization_id is not distinct from old.organization_id then return new;end if;
 select subscription_plan into plan from public.organizations where id=new.organization_id for update;
 if plan='trial' and (select count(*) from public.members where organization_id=new.organization_id)>=10 then raise exception 'Your free trial includes up to 10 members. Upgrade your plan to add more members.';end if;
 return new;
end $$;
revoke all on function public.enforce_trial_member_capacity() from public,anon,authenticated;
create trigger enforce_trial_member_capacity before insert or update of organization_id on public.members for each row execute function public.enforce_trial_member_capacity();

-- The fresh row is locked and rechecked so a concurrent renewal cannot be expired.
create function public.expire_cooperative_subscription(p_org uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare o public.organizations; original_end timestamptz; fixed boolean:=false;
begin
 select * into o from public.organizations where id=p_org for update;
 if not found or o.subscription_status not in ('active','trial') then return null;end if;
 if o.scheduled_subscription_start is not null and o.scheduled_subscription_start<=now() then
  perform public.activate_due_cooperative_subscription(p_org);
  select * into o from public.organizations where id=p_org;
 end if;
 original_end:=o.subscription_end_date;
 if o.subscription_status='trial' and o.subscription_end_date is null then
  o.subscription_end_date:=coalesce(o.subscription_start_date+interval '7 days',now());fixed:=true;
 end if;
 if o.subscription_end_date>now() then
  if fixed then update public.organizations set subscription_end_date=o.subscription_end_date,updated_at=now() where id=p_org;end if;
  return case when fixed then jsonb_build_object('fixed',true,'expired',false) else null end;
 end if;
 update public.organizations set subscription_status='expired',subscription_end_date=o.subscription_end_date,updated_at=now() where id=p_org;
 insert into public.admin_access_events(organization_id,actor_kind,event,outcome,details) values(p_org,'platform','subscription.expired','info',jsonb_build_object('plan',o.subscription_plan,'end_date',o.subscription_end_date,'missing_date_repaired',fixed));
 insert into public.notifications(organization_id,notification_type,title,message,is_read) values(p_org,'subscription_expired','Subscription renewal required','Your subscription has ended. Open Subscription to select a paid plan and continue.',false);
 return jsonb_build_object('expired',true,'fixed',fixed,'id',o.id,'name',o.name,'email',o.email,'plan',o.subscription_plan,'end_date',o.subscription_end_date);
end $$;
revoke all on function public.expire_cooperative_subscription(uuid) from public,anon,authenticated;
grant execute on function public.expire_cooperative_subscription(uuid) to service_role;
