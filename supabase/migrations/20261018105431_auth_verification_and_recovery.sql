-- Existing accounts retain access. Newly registered members explicitly start unverified.
alter table public.members add column if not exists custom_data jsonb not null default '{}';
alter table public.members add column if not exists email_verified boolean not null default true;
alter table public.members add column if not exists email_verified_at timestamptz;
alter table public.members add column if not exists auth_version integer not null default 0;
alter table public.members add column if not exists phone_verified boolean not null default false;
alter table public.members add column if not exists phone_verified_at timestamptz;
create table if not exists public.auth_action_tokens (
  token_hash text primary key,
  member_id uuid not null references public.members(id) on delete cascade,
  email text not null,
  purpose text not null check (purpose in ('verify', 'reset')),
  auth_version integer not null default 0,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz
);
create index if not exists auth_action_tokens_member_idx on public.auth_action_tokens(member_id);
alter table public.auth_action_tokens enable row level security;
revoke all on public.auth_action_tokens from anon, authenticated;
grant all on public.auth_action_tokens to service_role;
create table if not exists public.auth_rate_limits (
  bucket_key text primary key,
  requests integer not null,
  window_start timestamptz not null
);
alter table public.auth_rate_limits enable row level security;
revoke all on public.auth_rate_limits from anon, authenticated;
grant all on public.auth_rate_limits to service_role;
create or replace function public.take_auth_rate_limit(bucket_key text, max_requests integer)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare hits integer;
begin
  if max_requests < 1 or max_requests > 100 then return false; end if;
  insert into public.auth_rate_limits as limits(bucket_key, requests, window_start)
  values (bucket_key, 1, now())
  on conflict on constraint auth_rate_limits_pkey do update
  set requests = case when limits.window_start < now() - interval '15 minutes' then 1 else limits.requests + 1 end,
      window_start = case when limits.window_start < now() - interval '15 minutes' then now() else limits.window_start end
  returning requests into hits;
  return hits <= max_requests;
end $$;
revoke all on function public.take_auth_rate_limit(text, integer) from public, anon, authenticated;
grant execute on function public.take_auth_rate_limit(text, integer) to service_role;
create or replace function public.consume_member_auth_action(action_hash text, action_purpose text, new_password_hash text default null)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare action public.auth_action_tokens%rowtype; current_version integer;
begin
  select * into action from public.auth_action_tokens
    where token_hash = action_hash and purpose = action_purpose and used_at is null and expires_at > now()
    for update;
  if not found then return false; end if;
  select auth_version into current_version from public.members
    where id = action.member_id and email = action.email for update;
  if not found or current_version <> action.auth_version then return false; end if;
  if action_purpose = 'reset' then
    if new_password_hash is null or new_password_hash !~ '^\$2[aby]\$' then return false; end if;
    update public.members set password_hash = new_password_hash, temporary_password = null,
      password_changed = true, email_verified = true, email_verified_at = now(),
      auth_version = auth_version + 1, login_attempts = 0, locked_until = null
      where id = action.member_id;
  elsif action_purpose = 'verify' then
    update public.members set email_verified = true, email_verified_at = now() where id = action.member_id;
  else return false;
  end if;
  update public.auth_action_tokens set used_at = now() where token_hash = action_hash;
  return true;
end $$;
revoke all on function public.consume_member_auth_action(text, text, text) from public, anon, authenticated;
grant execute on function public.consume_member_auth_action(text, text, text) to service_role;
