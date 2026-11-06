begin;
create table private.cooperative_portal_names (
 name text primary key check(private.valid_cooperative_subdomain(name)),
 organization_id uuid references public.organizations(id) on delete set null,
 reserved_at timestamptz not null default now()
);
alter table private.cooperative_portal_names enable row level security;
revoke all on private.cooperative_portal_names from public,anon,authenticated;
grant select,insert on private.cooperative_portal_names to service_role;
insert into private.cooperative_portal_names(name,organization_id) select portal_subdomain,id from public.organizations;
create function private.reserve_cooperative_portal_name() returns trigger language plpgsql set search_path='' as $$
declare owner_id uuid;
begin
 select organization_id into owner_id from private.cooperative_portal_names where name=new.portal_subdomain for update;
 if found then
   if owner_id is distinct from new.id then raise exception 'That cooperative address is already reserved' using errcode='23505';end if;
 else
   insert into private.cooperative_portal_names(name,organization_id) values(new.portal_subdomain,new.id);
 end if;
 return new;
end;$$;
revoke all on function private.reserve_cooperative_portal_name() from public,anon,authenticated;
grant execute on function private.reserve_cooperative_portal_name() to service_role;
create trigger reserve_cooperative_portal_name after insert or update of portal_subdomain on public.organizations for each row execute function private.reserve_cooperative_portal_name();
create function public.cooperative_subdomain_available(p_name text) returns boolean language sql stable set search_path='' as $$
 select private.valid_cooperative_subdomain(p_name) and not exists(select 1 from private.cooperative_portal_names where name=p_name) and not exists(select 1 from public.organizations where portal_subdomain=p_name);
$$;
revoke all on function public.cooperative_subdomain_available(text) from public,anon,authenticated;
grant execute on function public.cooperative_subdomain_available(text) to service_role;
create or replace function private.assign_cooperative_subdomain() returns trigger language plpgsql set search_path='' as $$
declare base text; candidate text; suffix integer:=0;
begin
 if new.portal_subdomain is null then
   perform pg_advisory_xact_lock(816402629);
   base:=trim(both '-' from regexp_replace(lower(coalesce(new.name,'')),'[^a-z0-9]+','-','g'));
   if base !~ '^[a-z]' or length(base)<3 then base:='coop-'||replace(lower(coalesce(new.cooperative_id,new.id::text)),'-','');end if;
   base:=trim(trailing '-' from left(base,30));candidate:=base;
   while not private.valid_cooperative_subdomain(candidate) or exists(select 1 from public.organizations o where o.portal_subdomain=candidate and o.id<>new.id) or exists(select 1 from private.cooperative_portal_names n where n.name=candidate and n.organization_id is distinct from new.id) loop
     suffix:=suffix+1;candidate:=left(base,30)||'-'||suffix::text;
     if suffix>10000 then raise exception 'A cooperative address could not be allocated';end if;
   end loop;
   new.portal_subdomain:=candidate;
 end if;
 if not private.valid_cooperative_subdomain(new.portal_subdomain) then raise exception 'Choose a valid cooperative address' using errcode='23514';end if;
 return new;
end;$$;

notify pgrst,'reload schema';
commit;
