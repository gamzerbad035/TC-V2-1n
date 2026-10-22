-- Payment configuration is a server-only resource. Public keys are returned by
-- scoped API responses; stored secret keys are never exposed by the Data API.
alter table public.paystack_settings enable row level security;
revoke all on public.paystack_settings from public,anon,authenticated;
grant all on public.paystack_settings to service_role;
