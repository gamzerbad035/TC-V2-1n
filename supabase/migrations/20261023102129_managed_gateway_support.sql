alter table public.paystack_settings add column managed_by_platform boolean not null default false;
alter table public.organizations add column receiving_account_consent boolean not null default false;
create table public.cooperative_receiving_setup (
 organization_id uuid primary key references public.organizations(id) on delete cascade,
 status text not null check(status in ('authorization_required','waiting_gateway','profile_required','pending','active','needs_review')),
 updated_at timestamptz not null default now()
);
alter table public.cooperative_receiving_setup enable row level security;
revoke all on public.cooperative_receiving_setup from public,anon,authenticated;
grant all on public.cooperative_receiving_setup to service_role;
