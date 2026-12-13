-- Auth identities are created by the server. All cooperative rows and the
-- subdomain reservation must commit together, including the active owner.
create function public.create_administrative_cooperative(
  p_actor uuid, p_owner uuid, p_name text, p_email text, p_phone text,
  p_address text, p_contact text, p_plan text, p_code text
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  org public.organizations%rowtype;
  begins timestamptz := now();
  term interval;
begin
  if not exists(select from public.super_admins where user_id=p_actor and status='active')
     or p_actor=p_owner or exists(select from public.super_admins where user_id=p_owner) then
    raise exception 'Administrative access required' using errcode='42501';
  end if;
  term := case
    when p_plan='trial' then interval '7 days'
    when p_plan in ('basic_monthly','standard_monthly','premium_monthly') then interval '1 month'
    when p_plan in ('basic_annual','standard_annual','premium_annual') then interval '1 year'
  end;
  if term is null or p_code !~ '^COOP[0-9]{8}$' or p_owner is null then
    raise exception 'Invalid cooperative details' using errcode='22023';
  end if;
  if exists(select from public.organizations where lower(email)=p_email)
      or exists(select from public.organization_admins where lower(email)=p_email or user_id=p_owner) then
    raise exception 'Account already registered' using errcode='23505';
  end if;

  insert into public.organizations (
    name,email,phone,address,official_email,official_phone,primary_contact_person,
    cooperative_id,slug,subscription_plan,subscription_start_date,subscription_end_date,
    status,subscription_status,admin_created,approved_by,approved_at
  ) values (
    p_name,p_email,p_phone,p_address,p_email,p_phone,p_contact,p_code,lower(p_code),
    p_plan,begins,begins+term,'active',case when p_plan='trial' then 'trial' else 'active' end,
    true,p_actor::text,begins
  ) returning * into org;
  insert into public.organization_admins (user_id,organization_id,full_name,email,phone,role,is_primary,status)
    values(p_owner,org.id,p_contact,p_email,p_phone,'super_admin',true,'active');
  insert into public.cooperative_users (user_id,organization_id,full_name,email,phone,role,status)
    values(p_owner,org.id,p_contact,p_email,p_phone,'admin','active');
  insert into public.cooperative_wallets(organization_id,balance,total_loans_disbursed,total_repayments_received,total_deposits,total_withdrawals)
    values(org.id,0,0,0,0,0) on conflict (organization_id) do nothing;
  return jsonb_build_object('id',org.id,'cooperative_id',org.cooperative_id,'portal_subdomain',org.portal_subdomain);
end;
$$;
revoke all on function public.create_administrative_cooperative(uuid,uuid,text,text,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.create_administrative_cooperative(uuid,uuid,text,text,text,text,text,text,text) to service_role;

-- The same hashed account key covers password and authenticator failures.
-- Only one attempt can be in flight. An abandoned request releases itself.
create table private.administrative_sign_in (
  account_key text primary key,
  failures smallint not null default 0 check (failures between 0 and 3),
  expires_at timestamptz not null,
  attempt uuid,
  busy_until timestamptz
);
alter table private.administrative_sign_in enable row level security;
revoke all on private.administrative_sign_in from public, anon, authenticated;
grant select,insert,update,delete on private.administrative_sign_in to service_role;
create index administrative_sign_in_expiry on private.administrative_sign_in(expires_at);

create function public.administrative_sign_in_attempt(p_key text,p_attempt uuid,p_action text)
returns integer language plpgsql security invoker set search_path='' as $$
declare
  entry private.administrative_sign_in%rowtype;
  t timestamptz := clock_timestamp();
begin
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' or p_attempt is null then raise exception 'Invalid attempt'; end if;
  if p_action='begin' then
    delete from private.administrative_sign_in where expires_at<=t and coalesce(busy_until,t)<=t;
    insert into private.administrative_sign_in(account_key,expires_at)
      values(p_key,t+interval '1 minute') on conflict do nothing;
  end if;
  select * into entry from private.administrative_sign_in where account_key=p_key for update;
  if not found then
    if p_action='check' then return 0; end if;
    raise exception 'Attempt not available';
  end if;
  if entry.failures=3 and entry.expires_at>t then
    return ceil(extract(epoch from entry.expires_at-t))::integer;
  end if;
  if p_action in ('begin','check') then
    if entry.busy_until>t then return -1; end if;
    if p_action='begin' then
      update private.administrative_sign_in set attempt=p_attempt,busy_until=t+interval '45 seconds',
        failures=case when expires_at<=t then 0 else failures end
        where account_key=p_key;
    end if;
    return 0;
  end if;
  if entry.attempt is distinct from p_attempt or entry.busy_until<=t then raise exception 'Stale attempt'; end if;
  if p_action='success' or (p_action='release' and entry.failures=0) then
    delete from private.administrative_sign_in where account_key=p_key;
  elsif p_action='failure' then
    update private.administrative_sign_in set failures=failures+1,expires_at=t+interval '24 hours',
      attempt=null,busy_until=null where account_key=p_key;
    if entry.failures=2 then return 86400; end if;
  elsif p_action='release' then
    update private.administrative_sign_in set attempt=null,busy_until=null where account_key=p_key;
  else raise exception 'Invalid action';
  end if;
  return 0;
end;
$$;
revoke all on function public.administrative_sign_in_attempt(text,uuid,text) from public,anon,authenticated;
grant execute on function public.administrative_sign_in_attempt(text,uuid,text) to service_role;
notify pgrst, 'reload schema';
