begin;
create function public.activate_business_trial(p_org uuid,p_owner uuid,p_started timestamptz)
returns void language plpgsql set search_path='' as $$
begin
 insert into public.business_entitlements(organization_id,plan,valid_until)
 values(p_org,'starter',p_started+interval '7 days') on conflict do nothing;
 insert into public.business_owner_grants values(p_org,p_owner) on conflict do nothing;
end $$;
revoke all on function public.activate_business_trial(uuid,uuid,timestamptz) from public,anon,authenticated;
grant execute on function public.activate_business_trial(uuid,uuid,timestamptz) to service_role;
commit;

begin;
create table public.business_subscription_events (
 id bigint generated always as identity primary key, organization_id uuid not null references public.business_entitlements,
 platform_actor uuid not null,plan text not null,valid_until timestamptz not null,created_at timestamptz not null default now()
);
alter table public.business_subscription_events enable row level security;
revoke all on public.business_subscription_events from public,anon,authenticated;
grant select,insert on public.business_subscription_events to service_role;
grant usage on sequence public.business_subscription_events_id_seq to service_role;
create function public.set_business_subscription(p_org uuid,p_owner uuid,p_actor uuid,p_plan text,p_end date)
returns void language plpgsql set search_path='' as $$
declare expiry timestamptz:=(p_end+1)::timestamp at time zone 'Africa/Lagos';
begin
 insert into public.business_entitlements values(p_org,p_plan,expiry)
 on conflict(organization_id) do update set plan=excluded.plan,valid_until=excluded.valid_until;
 insert into public.business_owner_grants values(p_org,p_owner) on conflict do nothing;
 insert into public.business_subscription_events(organization_id,platform_actor,plan,valid_until) values(p_org,p_actor,p_plan,expiry);
end $$;
revoke all on function public.set_business_subscription(uuid,uuid,uuid,text,date) from public,anon,authenticated;
grant execute on function public.set_business_subscription(uuid,uuid,uuid,text,date) to service_role;
commit;
