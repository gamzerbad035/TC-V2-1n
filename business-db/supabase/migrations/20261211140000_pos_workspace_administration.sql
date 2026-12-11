-- Keep sale and stock history available for recovery when POS access is removed.
create function public.manage_pos_workspace(p_org uuid,p_actor uuid,p_action text,p_name text)
returns void language plpgsql set search_path='' as $$
declare entitlement public.business_entitlements;
begin
 select * into strict entitlement from public.business_entitlements where organization_id=p_org for update;
 if p_action='remove' then
   update public.business_entitlements set valid_until='-infinity' where organization_id=p_org;
 elsif p_action='rename' and length(trim(p_name)) between 1 and 160 then
   update public.business_profiles set name=trim(p_name) where organization_id=p_org;
   if not found then raise exception 'Complete the business profile before renaming it'; end if;
 else raise exception 'Invalid workspace action'; end if;
 insert into public.business_subscription_events(organization_id,platform_actor,plan,valid_until)
 select organization_id,p_actor,plan,valid_until from public.business_entitlements where organization_id=p_org;
end $$;
revoke all on function public.manage_pos_workspace(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.manage_pos_workspace(uuid,uuid,text,text) to service_role;
