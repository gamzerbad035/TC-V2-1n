-- Limit identity lookup to a verified-email predicate; do not grant access to auth.users.
create function private.business_owner_email_verified(p_owner uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from auth.users where id = p_owner and email_confirmed_at is not null);
$$;
revoke all on function private.business_owner_email_verified(uuid) from public, anon, authenticated;
grant execute on function private.business_owner_email_verified(uuid) to service_role;

create or replace function public.register_business_portal(p_owner uuid, p_name text, p_slug text)
returns public.business_portals language plpgsql set search_path = '' as $$
declare portal public.business_portals;
begin
  if not private.business_owner_email_verified(p_owner) then
    raise exception 'Verified account required';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_owner::text, 0));
  select * into portal from public.business_portals where owner_id = p_owner;
  if found then return portal; end if;
  insert into private.cooperative_portal_names(name) values(p_slug);
  insert into public.business_portals(name, portal_subdomain, owner_id)
    values(p_name, p_slug, p_owner) returning * into portal;
  return portal;
end;
$$;
