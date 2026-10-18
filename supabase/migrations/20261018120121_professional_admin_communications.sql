-- Additive: does not alter existing tenant policies or legacy broadcasts.
create table public.console_settings (
  singleton boolean primary key default true check (singleton),
  platform_name text not null default 'TrustCoop' check (length(platform_name) between 1 and 80),
  support_email text not null default 'support@trustcoopapp.com',
  email_broadcasts_enabled boolean not null default true,
  member_broadcasts_enabled boolean not null default true,
  maintenance_notice text not null default '' check (length(maintenance_notice) <= 1000),
  updated_by uuid, updated_at timestamptz not null default now()
);
insert into public.console_settings(singleton) values(true);
create table public.admin_access_events (
 id uuid primary key default gen_random_uuid(),
 user_id uuid, organization_id uuid references public.organizations(id) on delete set null,
 actor_kind text not null check (actor_kind in ('platform','cooperative')),
 actor_email text, event text not null, outcome text not null check (outcome in ('success','failure','info')),
 ip_address inet, ip_source text not null default 'unavailable', user_agent text,
 details jsonb not null default '{}', created_at timestamptz not null default now()
);
create index admin_access_events_time_idx on public.admin_access_events(created_at desc);
create index admin_access_events_org_time_idx on public.admin_access_events(organization_id,created_at desc);
create table public.console_announcements (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid references public.organizations(id) on delete cascade,
 scope text not null check(scope in ('platform','members')),
 title text not null check(length(title) between 1 and 160),
 message text not null check(length(message) between 1 and 10000),
 category text not null check(category in ('maintenance','announcement','alert')),
 status text not null default 'published' check(status in ('published','withdrawn')),
 send_email boolean not null default false,
 recipient_count integer not null default 0,
 request_id uuid not null unique,
 created_by uuid not null, created_at timestamptz not null default now(), expires_at timestamptz,
 check ((scope='platform' and organization_id is null) or (scope='members' and organization_id is not null and not send_email)),
 check(expires_at is null or expires_at > created_at)
);
create index console_announcements_scope_idx on public.console_announcements(scope,organization_id,created_at desc);
create table public.announcement_email_batches (
 id uuid primary key default gen_random_uuid(),
 announcement_id uuid not null references public.console_announcements(id) on delete cascade,
 payload jsonb not null,
 recipient_count integer not null check(recipient_count between 1 and 100),
 status text not null default 'pending' check(status in ('pending','processing','submitted','failed','review')),
 first_attempt_at timestamptz, lease_until timestamptz, submitted_at timestamptz,
 attempts integer not null default 0, error_code text, provider_ids jsonb,
 created_at timestamptz not null default now()
);
create index announcement_batches_idx on public.announcement_email_batches(announcement_id,status);
-- All access is through authenticated, tenant-scoped server handlers.
alter table public.console_settings enable row level security;
alter table public.admin_access_events enable row level security;
alter table public.console_announcements enable row level security;
alter table public.announcement_email_batches enable row level security;
revoke all on public.console_settings,public.admin_access_events,public.console_announcements,public.announcement_email_batches from public,anon,authenticated;
grant all on public.console_settings,public.admin_access_events,public.console_announcements,public.announcement_email_batches to service_role;
create function public.publish_console_announcement(p_announcement jsonb,p_batches jsonb default '[]')
returns uuid language plpgsql security invoker set search_path='' as $$
declare announcement_id uuid; b jsonb;
begin
 insert into public.console_announcements(organization_id,scope,title,message,category,send_email,recipient_count,request_id,created_by,expires_at)
 values((p_announcement->>'organization_id')::uuid,p_announcement->>'scope',p_announcement->>'title',p_announcement->>'message',p_announcement->>'category',
 (p_announcement->>'send_email')::boolean,(p_announcement->>'recipient_count')::integer,(p_announcement->>'request_id')::uuid,(p_announcement->>'created_by')::uuid,(p_announcement->>'expires_at')::timestamptz)
 returning id into announcement_id;
 for b in select value from jsonb_array_elements(p_batches) loop
  insert into public.announcement_email_batches(announcement_id,payload,recipient_count) values(announcement_id,b,jsonb_array_length(b));
 end loop;
 return announcement_id;
end $$;
create function public.claim_announcement_email_batch(p_announcement_id uuid)
returns setof public.announcement_email_batches language plpgsql security invoker set search_path='' as $$
begin
 -- An ambiguous attempt older than the provider's idempotency window must be reviewed, not resent.
 update public.announcement_email_batches set status='review',error_code='idempotency_window_elapsed'
 where announcement_id=p_announcement_id and status in ('processing','failed') and first_attempt_at < now()-interval '23 hours';
 return query update public.announcement_email_batches set status='processing',attempts=attempts+1,
 first_attempt_at=coalesce(first_attempt_at,now()),lease_until=now()+interval '2 minutes',error_code=null
 where id=(select b.id from public.announcement_email_batches b
 where b.announcement_id=p_announcement_id and (b.status in ('pending','failed') or (b.status='processing' and b.lease_until<now()))
 and exists(select 1 from public.console_announcements a where a.id=p_announcement_id and a.status='published')
 order by b.created_at,b.id for update skip locked limit 1) returning *;
end $$;
revoke all on function public.publish_console_announcement(jsonb,jsonb),public.claim_announcement_email_batch(uuid) from public,anon,authenticated;
grant execute on function public.publish_console_announcement(jsonb,jsonb),public.claim_announcement_email_batch(uuid) to service_role;

-- Whole-dataset aggregates avoid PostgREST's default row cap in platform reporting.
create function public.console_platform_report()
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object(
 'cooperatives',(select count(*) from public.organizations),
 'active_cooperatives',(select count(*) from public.organizations where status in ('active','approved')),
 'members',(select count(*) from public.members),
 'active_members',(select count(*) from public.members where status='active'),
 'disbursed_principal',(select coalesce(sum(loan_amount),0) from public.loans where status in ('active','disbursed','completed','defaulted')),
 'outstanding_balance',(select coalesce(sum(balance),0) from public.loans where status in ('active','disbursed','defaulted')),
 'completed_deposits',(select coalesce(sum(amount),0) from public.transactions where status='completed' and transaction_type='deposit'),
 'completed_repayments',(select coalesce(sum(amount),0) from public.transactions where status='completed' and transaction_type in ('repayment','loan_repayment')),
 'organization_status',coalesce((select jsonb_agg(row_to_json(s)) from (select status,count(*) as count from public.organizations group by status order by status)s),'[]'::jsonb),
 'plans',coalesce((select jsonb_agg(row_to_json(s)) from (select subscription_plan as name,subscription_status as status,count(*) as count from public.organizations group by subscription_plan,subscription_status order by subscription_plan,subscription_status)s),'[]'::jsonb),
 'loan_status',coalesce((select jsonb_agg(row_to_json(s)) from (select status,count(*) as count,coalesce(sum(loan_amount),0) as amount from public.loans group by status order by status)s),'[]'::jsonb),
 'transactions',coalesce((select jsonb_agg(row_to_json(s)) from (select transaction_type as name,status,count(*) as count,coalesce(sum(amount),0) as amount from public.transactions group by transaction_type,status order by transaction_type,status)s),'[]'::jsonb),
 'generated_at',now());
$$;
revoke all on function public.console_platform_report() from public,anon,authenticated;
grant execute on function public.console_platform_report() to service_role;
