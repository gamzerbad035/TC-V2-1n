-- The unique name guarantees a single owner even during simultaneous registrations.
create or replace function private.reserve_cooperative_portal_name()
returns trigger language plpgsql set search_path = '' as $$
begin
  insert into private.cooperative_portal_names(name, organization_id)
  values (new.portal_subdomain, new.id)
  on conflict (name) do nothing;

  if not found and not exists (
    select 1 from private.cooperative_portal_names
    where name = new.portal_subdomain and organization_id = new.id
  ) then
    raise exception 'That cooperative address is already reserved'
      using errcode = '23505';
  end if;
  return new;
end;
$$;

