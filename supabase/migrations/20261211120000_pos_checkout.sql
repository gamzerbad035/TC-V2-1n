create table public.pos_signup_orders (
 owner_id uuid primary key references auth.users(id), reference uuid not null unique default gen_random_uuid(),
 name text not null check(length(trim(name)) between 1 and 160), email text not null,
 slug text not null check(private.valid_cooperative_subdomain(slug)),
 plan text not null check(plan in ('starter','growth')), annual boolean not null,
 amount integer generated always as (case when plan='starter' then 500000 else 1200000 end * case when annual then 10 else 1 end) stored,
 checkout_url text, paid_at timestamptz, provider_id text unique, activated boolean not null default false,
 notified boolean not null default false
);
alter table public.pos_signup_orders enable row level security;
revoke all on public.pos_signup_orders from public,anon,authenticated;
grant select,insert,update on public.pos_signup_orders to service_role;
create table private.pos_address_holds(name text primary key,owner_id uuid not null unique references public.pos_signup_orders(owner_id),expires_at timestamptz not null);
grant select,insert,update,delete on private.pos_address_holds to service_role;
create function private.guard_pos_address_hold() returns trigger language plpgsql set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended(new.name,1));
 if exists(select from private.pos_address_holds where name=new.name and expires_at>now()) then
 raise exception 'Address reserved' using errcode='23505'; end if;
 return new;
end $$;
create trigger guard_pos_address_hold before insert on private.cooperative_portal_names for each row execute function private.guard_pos_address_hold();
create or replace function public.cooperative_subdomain_available(p_name text) returns boolean language sql stable set search_path='' as $$
 select private.valid_cooperative_subdomain(p_name) and not exists(select from private.cooperative_portal_names where name=p_name)
 and not exists(select from public.organizations where portal_subdomain=p_name)
 and not exists(select from private.pos_address_holds where name=p_name and expires_at>now());
$$;
create function public.prepare_pos_order(p_owner uuid,p_name text,p_email text,p_slug text,p_plan text,p_annual boolean)
returns public.pos_signup_orders language plpgsql set search_path='' as $$
declare o public.pos_signup_orders;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_owner::text,0));
 select * into o from public.pos_signup_orders where owner_id=p_owner for update;
 if found and o.paid_at is null then return o; end if;
 if exists(select from public.business_portals where owner_id=p_owner) then raise exception 'Workspace already exists'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_slug,1));
 delete from private.pos_address_holds where owner_id=p_owner or (name=p_slug and expires_at<=now());
 if not public.cooperative_subdomain_available(p_slug) then raise exception 'Address unavailable' using errcode='23505'; end if;
 insert into public.pos_signup_orders(owner_id,name,email,slug,plan,annual) values(p_owner,p_name,p_email,p_slug,p_plan,p_annual)
 on conflict(owner_id) do update set slug=excluded.slug returning * into o;
 insert into private.pos_address_holds values(p_slug,p_owner,now()+interval '30 minutes');
 return o;
end $$;
create function public.claim_paid_pos_portal(p_owner uuid) returns public.business_portals language plpgsql set search_path='' as $$
declare o public.pos_signup_orders; p public.business_portals;
begin
 select * into strict o from public.pos_signup_orders where owner_id=p_owner and paid_at is not null for update;
 select * into p from public.business_portals where owner_id=p_owner;
 if found then return p; end if;
 perform pg_advisory_xact_lock(hashtextextended(o.slug,1));
 delete from private.pos_address_holds where owner_id=p_owner;
 return public.register_business_portal(p_owner,o.name,o.slug);
end $$;
revoke all on function public.prepare_pos_order(uuid,text,text,text,text,boolean),public.claim_paid_pos_portal(uuid) from public,anon,authenticated;
grant execute on function public.prepare_pos_order(uuid,text,text,text,text,boolean),public.claim_paid_pos_portal(uuid) to service_role;
