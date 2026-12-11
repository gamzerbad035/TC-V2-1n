create function public.activate_paid_pos(p_org uuid,p_owner uuid,p_plan text,p_paid timestamptz,p_annual boolean)
returns void language plpgsql set search_path='' as $$
begin
 insert into public.business_entitlements values(p_org,p_plan,p_paid+case when p_annual then interval '1 year' else interval '1 month' end) on conflict do nothing;
 insert into public.business_owner_grants values(p_org,p_owner) on conflict do nothing;
end $$;
revoke all on function public.activate_paid_pos(uuid,uuid,text,timestamptz,boolean) from public,anon,authenticated;
grant execute on function public.activate_paid_pos(uuid,uuid,text,timestamptz,boolean) to service_role;
create function private.check_pos_cashier_limit() returns trigger language plpgsql set search_path='' as $$
declare cap integer;
begin
 select case plan when 'starter' then 2 when 'growth' then 10 end into cap from public.business_entitlements where organization_id=new.organization_id for update;
 if cap is not null and not exists(select from public.business_cashiers where organization_id=new.organization_id and email=new.email)
 and (select count(*) from public.business_cashiers where organization_id=new.organization_id)>=cap then raise exception 'Cashier limit reached'; end if;
 return new;
end $$;
create trigger check_pos_cashier_limit before insert on public.business_cashiers for each row execute function private.check_pos_cashier_limit();
