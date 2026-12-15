-- Public visitors confirm by email. No anonymous or browser access to contact lists.
create table public.newsletter_requests(
 token_hash text primary key check (length(token_hash)=64),
 email text not null check (email=lower(trim(email)) and length(email)<=254),
 subscribe boolean not null,
 message text check (length(message) between 1 and 1500),
 expires_at timestamptz not null default now()+interval '24 hours',
 check (subscribe or message is not null)
);
create index newsletter_request_expiry on public.newsletter_requests(expires_at);
create table public.newsletter_subscribers(
 email text primary key check (email=lower(trim(email)) and length(email)<=254),
 token uuid not null unique default gen_random_uuid(),
 confirmed_at timestamptz not null default now(),
 unsubscribed_at timestamptz
);
create table public.website_enquiries(
 id uuid primary key default gen_random_uuid(), email text not null,
 message text not null check(length(message) between 1 and 1500),
 created_at timestamptz not null default now(), resolved boolean not null default false
);
create index website_enquiries_created on public.website_enquiries(created_at desc);
alter table public.newsletter_requests enable row level security;
alter table public.newsletter_subscribers enable row level security;
alter table public.website_enquiries enable row level security;
revoke all on public.newsletter_requests,public.newsletter_subscribers,public.website_enquiries from public,anon,authenticated;
grant select,insert,update,delete on public.newsletter_requests,public.newsletter_subscribers,public.website_enquiries to service_role;

create function public.confirm_newsletter_request(p_hash text) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare r public.newsletter_requests%rowtype;
begin
 delete from public.newsletter_requests where token_hash=p_hash and expires_at>now() returning * into r;
 if not found then return null; end if;
 if r.subscribe then
   insert into public.newsletter_subscribers(email) values(r.email)
   on conflict(email) do update set unsubscribed_at=null,confirmed_at=now(),token=gen_random_uuid()
   where public.newsletter_subscribers.unsubscribed_at is not null;
 end if;
 if r.message is not null then
   insert into public.website_enquiries(email,message) values(r.email,r.message);
 end if;
 return jsonb_build_object('subscribed',r.subscribe,'enquiry',r.message is not null);
end $$;

-- One marketing opt-out covers an address even when it joined both lists.
create function public.unsubscribe_marketing(p_token uuid) returns boolean
language plpgsql security invoker set search_path='' as $$
declare address text;
begin
 select email into address from public.newsletter_subscribers where token=p_token;
 if not found then select lower(trim(email)) into address from public.engagement_preferences where token=p_token; end if;
 if address is null then return false; end if;
 update public.engagement_preferences set subscribed=false,updated_at=now() where lower(trim(email))=address and subscribed;
 update public.newsletter_subscribers set unsubscribed_at=now() where email=address and unsubscribed_at is null;
 delete from public.newsletter_requests where email=address and subscribe;
 return true;
end $$;

-- Keep historical delivery and inbox records when a newsletter is deleted.
alter table public.notification_email_deliveries drop constraint notification_email_deliveries_campaign_id_fkey,
 add constraint notification_email_deliveries_campaign_id_fkey foreign key(campaign_id) references public.engagement_campaigns(id) on delete set null;

-- Prioritise opted-in cooperative accounts so combined mailings still reach their inbox.
create function public.newsletter_queue(p_campaign uuid, p_limit int)
returns table(email text,token uuid,organization_id uuid,event_key text)
language sql stable security invoker set search_path='' as $$
 with campaign as (
  select * from public.engagement_campaigns where id=p_campaign and kind in ('newsletter','update')
  and active and launched and starts_at<=now() and ends_at>now()
 ), eligible as (
  select lower(trim(p.email)) email,p.token,p.organization_id from campaign c
  join public.engagement_preferences p on p.subscribed and p.updated_at<=c.starts_at
  join public.organizations o on o.id=p.organization_id and o.status in ('active','approved')
  join public.organization_admins a on a.organization_id=p.organization_id and a.user_id=p.user_id and a.status='active' and lower(trim(a.email))=lower(trim(p.email))
  where c.audience='all' or c.audience=case when o.subscription_status='expired' then 'expired'
       when o.subscription_status in ('trial','active') then split_part(o.subscription_plan,'_',1) end
  union all
  select s.email,s.token,null::uuid from campaign c join public.newsletter_subscribers s
    on s.unsubscribed_at is null and s.confirmed_at<=c.starts_at
  where c.audience='public' or (c.audience='all' and c.config->>'includeWebsite'='true')
 ), recipients as (
  select distinct on (e.email) e.*,'campaign:'||p_campaign::text||':'||encode(sha256(convert_to(e.email,'UTF8')),'hex') as event_key
  from eligible e order by e.email,e.organization_id nulls last
 )
 select r.* from recipients r where not exists(select 1 from public.notification_email_deliveries d where d.event_key=r.event_key)
 order by r.email limit greatest(1,least(p_limit,100))
$$;
revoke execute on function public.confirm_newsletter_request(text),public.unsubscribe_marketing(uuid),public.newsletter_queue(uuid,int) from public,anon,authenticated;
grant execute on function public.confirm_newsletter_request(text),public.unsubscribe_marketing(uuid),public.newsletter_queue(uuid,int) to service_role;
