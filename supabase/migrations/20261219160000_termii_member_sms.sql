-- Only service-role calls from authenticated server flows can reserve units.
-- No message bodies, recipient numbers or verification codes in this ledger.
create table public.member_sms_units (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  dispatch_key text not null check (length(dispatch_key) between 1 and 160),
  position integer not null check (position between 0 and 499),
  kind text not null check (kind in ('notice','otp')),
  created_at timestamptz not null default now(),
  units smallint not null check (units between 1 and 30),
  state text not null default 'reserved' check (state in ('reserved','unknown','accepted','rejected','delivered','failed')),
  provider_id text unique,
  primary key(organization_id,dispatch_key,position)
);
create index member_sms_month on public.member_sms_units (organization_id, created_at) where state <> 'rejected';
alter table public.member_sms_units enable row level security;
revoke all on public.member_sms_units from public,anon,authenticated;
grant select,insert,update on public.member_sms_units to service_role;

create function public.member_sms_usage(p_org uuid)
returns integer language sql stable security invoker set search_path='' as $$
  select coalesce(sum(units),0)::integer from public.member_sms_units
  where organization_id=p_org and state <> 'rejected'
  and created_at >= date_trunc('month', now() at time zone 'Africa/Lagos') at time zone 'Africa/Lagos'
$$;

create function public.reserve_member_sms(p_org uuid,p_key text,p_count integer,p_units integer,p_kind text)
returns text language plpgsql security invoker set search_path='' as $$
declare
  plan text;
begin
  if p_count is null or p_count not between 1 and 500 or p_units is null or p_units not between 1 and 30
    or (p_kind <> 'notice' and p_count <> 1) then return 'invalid'; end if;
  -- Serialize requests against the same subscription and read the current plan under lock.
  select subscription_plan into plan from public.organizations
    where id=p_org and status in ('active','approved') and subscription_status='active'
    and subscription_end_date>now() for update;
  if plan is null or plan not in ('standard_monthly','standard_annual','premium_monthly','premium_annual')
    then return 'blocked'; end if;
  if exists (select 1 from public.member_sms_units where organization_id=p_org and dispatch_key=p_key)
    then return 'duplicate'; end if;
  if plan in ('standard_monthly','standard_annual') and public.member_sms_usage(p_org)+p_count*p_units > 500
    then return 'limit'; end if;
  insert into public.member_sms_units(organization_id,dispatch_key,position,kind,units)
    select p_org,p_key,i,p_kind,p_units from generate_series(0,p_count-1) i;
  return 'reserved';
end $$;

-- History exposes only totals for a cooperative's own recent dispatches.
create function public.member_sms_history(p_org uuid,p_keys text[])
returns table(dispatch_key text,delivered bigint,failed bigint,pending bigint,used bigint)
language sql stable security invoker set search_path='' as $$
  select dispatch_key, count(*) filter(where state='delivered'),
    count(*) filter(where state in ('failed','rejected')),
    count(*) filter(where state in ('reserved','unknown','accepted')),
    coalesce(sum(units) filter(where state<>'rejected'),0)
  from public.member_sms_units where organization_id=p_org and dispatch_key=any(p_keys)
  group by dispatch_key
$$;
revoke all on function public.member_sms_usage(uuid),public.reserve_member_sms(uuid,text,integer,integer,text),public.member_sms_history(uuid,text[]) from public,anon,authenticated;
grant execute on function public.member_sms_usage(uuid),public.reserve_member_sms(uuid,text,integer,integer,text),public.member_sms_history(uuid,text[]) to service_role;
