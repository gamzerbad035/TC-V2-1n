-- Private provider delivery tracking. Financial ledgers and historical SMS entries stay intact.
create table public.notification_email_deliveries (
 event_key text primary key check(length(event_key)<=300),
 organization_id uuid references public.organizations(id) on delete cascade,
 member_id uuid references public.members(id) on delete cascade,
 event text not null check(length(event)<=80),
 recipient text not null check(length(recipient)<=320),
 status text not null default 'sending' check(status in ('sending','sent','failed')),
 provider_message_id text,
 created_at timestamptz not null default now(),
 finished_at timestamptz
);
alter table public.notification_email_deliveries enable row level security;
revoke all on public.notification_email_deliveries from public,anon,authenticated;
grant all on public.notification_email_deliveries to service_role;
create index notification_email_org_created_idx on public.notification_email_deliveries(organization_id,created_at);
create index notification_email_member_idx on public.notification_email_deliveries(member_id);
