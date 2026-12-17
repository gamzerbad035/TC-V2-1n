-- Run in the CoovantaOS database before enabling WhatsApp automation.
create table if not exists public.whatsapp_webhook_receipts (
  message_id text primary key,
  state text not null check (state in ('claimed','accepted','rejected','uncertain')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.whatsapp_webhook_receipts enable row level security;
revoke all on public.whatsapp_webhook_receipts from public, anon, authenticated;
grant select, insert, update, delete on public.whatsapp_webhook_receipts to service_role;
