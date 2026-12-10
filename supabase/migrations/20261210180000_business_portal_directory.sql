begin;
-- Identity and DNS allocation belong in the shared identity project. POS transactions live separately.
create table public.business_portals (
 id uuid primary key default gen_random_uuid(),
 portal_subdomain text not null unique check(private.valid_cooperative_subdomain(portal_subdomain)),
 name text not null check(length(trim(name)) between 1 and 160),
 owner_id uuid not null unique references auth.users(id),
 created_at timestamptz not null default now()
);
alter table public.business_portals enable row level security;
revoke all on public.business_portals from public,anon,authenticated;
grant select,insert on public.business_portals to service_role;
create function public.register_business_portal(p_owner uuid,p_name text,p_slug text)
returns public.business_portals language plpgsql set search_path='' as $$
declare portal public.business_portals;
begin
 perform 1 from auth.users where id=p_owner and email_confirmed_at is not null for update;
 if not found then raise exception 'Verified account required'; end if;
 select * into portal from public.business_portals where owner_id=p_owner;
 if found then return portal; end if;
 -- A permanent reservation with no cooperative owner also blocks cooperative renames and automatic allocation.
 insert into private.cooperative_portal_names(name) values(p_slug);
 insert into public.business_portals(name,portal_subdomain,owner_id) values(p_name,p_slug,p_owner) returning * into portal;
 return portal;
end $$;
revoke all on function public.register_business_portal(uuid,text,text) from public,anon,authenticated;
grant execute on function public.register_business_portal(uuid,text,text) to service_role;
commit;
