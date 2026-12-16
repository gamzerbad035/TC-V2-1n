-- A revision publishes all six prices together. Issued invoices keep their agreed totals.
create table public.subscription_pricing (
  revision integer primary key check (revision > 0),
  prices jsonb not null check (jsonb_typeof(prices)='object'),
  published_at timestamptz not null default now(),
  published_by uuid,
  check (revision=1 or published_by is not null)
);
alter table public.subscription_pricing enable row level security;
revoke all on public.subscription_pricing from public,anon,authenticated,service_role;
grant select,insert on public.subscription_pricing to service_role;
insert into public.subscription_pricing(revision,prices) values
(1,'{"basic_monthly":30000,"basic_annual":360000,"standard_monthly":70000,"standard_annual":840000,"premium_monthly":100000,"premium_annual":1200000}');

create function public.check_subscription_prices() returns trigger
language plpgsql security invoker set search_path='' as $$
declare previous public.subscription_pricing%rowtype;
begin
  -- Serialize publication against discount activation. Neither operation touches invoices.
  perform pg_catalog.pg_advisory_xact_lock(958212,1);
  select * into strict previous from public.subscription_pricing order by revision desc limit 1;
  if tg_table_name='engagement_campaigns' then
    if exists (select 1 from jsonb_each_text(previous.prices) p
      where new.config->>'plan' in ('all',p.key) and (new.config->>'value')::numeric >= p.value::numeric)
    then raise exception 'discount_conflict'; end if;
    return new;
  end if;
  if new.revision <> previous.revision+1 then raise exception 'stale_revision'; end if;
  if not exists(select 1 from public.super_admins where user_id=new.published_by and role='super_admin' and status='active')
    then raise exception 'invalid_publisher'; end if;
  if new.prices=previous.prices or not (new.prices ?& array['basic_monthly','basic_annual','standard_monthly','standard_annual','premium_monthly','premium_annual'])
    or (select count(*) from jsonb_object_keys(new.prices))<>6
    or exists(select 1 from jsonb_each(new.prices) p where jsonb_typeof(p.value)<>'number' or p.value::text !~ '^[1-9][0-9]{0,8}$')
    then raise exception 'invalid_prices'; end if;
  if exists(select 1 from public.engagement_campaigns c cross join jsonb_each_text(new.prices) p
    where c.kind='discount' and c.active and c.ends_at>now() and c.config->>'unit'='naira'
    and c.config->>'plan' in ('all',p.key) and (c.config->>'value')::numeric >= p.value::numeric)
    then raise exception 'discount_conflict'; end if;
  new.published_at:=clock_timestamp();
  return new;
end $$;
revoke execute on function public.check_subscription_prices() from public,anon,authenticated;
grant execute on function public.check_subscription_prices() to service_role;
create trigger validate_price_revision before insert on public.subscription_pricing
for each row execute function public.check_subscription_prices();
create trigger validate_active_discount before insert or update on public.engagement_campaigns
for each row when (new.kind='discount' and new.active and new.config->>'unit'='naira')
execute function public.check_subscription_prices();
