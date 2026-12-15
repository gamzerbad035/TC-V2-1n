-- Campaigns are inert until separately activated by a platform administrator.
create table public.engagement_campaigns (
 id uuid primary key default gen_random_uuid(),
 kind text not null check(kind in ('newsletter','update','discount','banner','popup')),
 title text not null check(length(title) between 1 and 120),
 body text not null check(length(body)<=5000),
 audience text not null check(audience in ('all','public','trial','basic','standard','premium','expired')),
 starts_at timestamptz not null, ends_at timestamptz not null check(ends_at>starts_at),
 config jsonb not null default '{}',
 active boolean not null default false,
 launched boolean not null default false,
 created_at timestamptz not null default now()
);
create index engagement_active on public.engagement_campaigns(kind,starts_at,ends_at) where active;
create table public.engagement_preferences (
 organization_id uuid references public.organizations on delete cascade,
 user_id uuid references auth.users on delete cascade,
 email text not null, subscribed boolean not null default false,
 token uuid unique not null default gen_random_uuid(), updated_at timestamptz not null default now(),
 primary key(organization_id,user_id)
);
create table public.inbox_state (
 organization_id uuid references public.organizations on delete cascade,
 user_id uuid references auth.users on delete cascade,
 message_key text check(length(message_key)<=320),
 seen boolean not null default false, starred boolean not null default false, archived boolean not null default false,
 primary key(organization_id,user_id,message_key)
);
create table public.engagement_settings (
 singleton boolean primary key default true check(singleton),
 reminders boolean not null default false
);
insert into public.engagement_settings default values;
alter table public.engagement_campaigns enable row level security;
alter table public.engagement_preferences enable row level security;
alter table public.inbox_state enable row level security;
alter table public.engagement_settings enable row level security;
revoke all on public.engagement_campaigns,public.engagement_preferences,public.inbox_state,public.engagement_settings from public,anon,authenticated;
grant all on public.engagement_campaigns,public.engagement_preferences,public.inbox_state,public.engagement_settings to service_role;
alter table public.notification_email_deliveries add column inbox_title text, add column inbox_message text, add column campaign_id uuid references public.engagement_campaigns;
create index engagement_delivery on public.notification_email_deliveries(campaign_id) where campaign_id is not null;
alter table public.cooperative_subscription_invoices add column original_amount_kobo bigint, add column discount_id uuid references public.engagement_campaigns;
create index engagement_discounts on public.cooperative_subscription_invoices(discount_id) where discount_id is not null;

-- An invoice stores the agreed price. Quotes and storefront previews share this calculation.
create function public.engagement_price(p_plan text,p_amount bigint,p_purpose text,p_code text)
returns table(discount_id uuid,amount_kobo bigint) language sql stable security invoker set search_path='' as $$
 with eligible as (
 select c.id,case when c.config->>'unit'='percent' then round(p_amount*(c.config->>'value')::numeric/100)::bigint
 else 100*(c.config->>'value')::bigint end as saving
 from public.engagement_campaigns c
 where c.kind='discount' and c.active and now()>=c.starts_at and now()<c.ends_at
 and (c.config->>'plan') in ('all',p_plan)
 and (c.config->>'purpose') in ('all',p_purpose)
 and coalesce(c.config->>'code','')=upper(trim(coalesce(p_code,'')))
 )
 select id,p_amount-saving from eligible where saving>0 and saving<p_amount order by saving desc,id limit 1
$$;
revoke execute on function public.engagement_price(text,bigint,text,text) from public,anon,authenticated;
grant execute on function public.engagement_price(text,bigint,text,text) to service_role;
create function public.engagement_totals() returns table(campaign_id uuid,sent bigint,failed bigint,redeemed bigint)
language sql stable security invoker set search_path='' as $$
 select c.id,(select count(*) from public.notification_email_deliveries d where d.campaign_id=c.id and d.status='sent'),
 (select count(*) from public.notification_email_deliveries d where d.campaign_id=c.id and d.status='failed'),
 (select count(*) from public.cooperative_subscription_invoices i where i.discount_id=c.id and i.mode='live' and i.status in ('completed','scheduled'))
 from public.engagement_campaigns c
$$;
revoke execute on function public.engagement_totals() from public,anon,authenticated;
grant execute on function public.engagement_totals() to service_role;
