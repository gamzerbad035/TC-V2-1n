begin;
alter table public.organizations add column portal_subdomain text;
create function private.valid_cooperative_subdomain(value text) returns boolean language sql immutable set search_path='' as $$
 select value ~ '^[a-z][a-z0-9-]{1,38}[a-z0-9]$' and value not like 'console-%' and value <> all(array['www','admin','member','members','staff','cooperative','cooperatives','api','app','auth','account','accounts','support','help','mail','email','smtp','imap','pop','ns','ns1','ns2','cdn','static','assets','status','billing','payments','webhooks','dev','test','staging','preview','localhost','security','console','dashboard','portal']);
$$;
revoke all on function private.valid_cooperative_subdomain(text) from public,anon,authenticated;
grant execute on function private.valid_cooperative_subdomain(text) to service_role;
create function private.assign_cooperative_subdomain() returns trigger language plpgsql set search_path='' as $$
declare base text; candidate text; suffix integer:=0;
begin
 if new.portal_subdomain is null then
   perform pg_advisory_xact_lock(816402629);
   base:=trim(both '-' from regexp_replace(lower(coalesce(new.name,'')),'[^a-z0-9]+','-','g'));
   if base !~ '^[a-z]' or length(base)<3 then base:='coop-'||replace(lower(coalesce(new.cooperative_id,new.id::text)),'-','');end if;
   base:=trim(trailing '-' from left(base,30));candidate:=base;
   while not private.valid_cooperative_subdomain(candidate) or exists(select 1 from public.organizations o where o.portal_subdomain=candidate and o.id<>new.id) loop
     suffix:=suffix+1;candidate:=left(base,30)||'-'||suffix::text;
     if suffix>10000 then raise exception 'A cooperative address could not be allocated';end if;
   end loop;
   new.portal_subdomain:=candidate;
 end if;
 if not private.valid_cooperative_subdomain(new.portal_subdomain) then raise exception 'Choose a valid cooperative address' using errcode='23514';end if;
 return new;
end;$$;
revoke all on function private.assign_cooperative_subdomain() from public,anon,authenticated;
grant execute on function private.assign_cooperative_subdomain() to service_role;
create unique index organizations_portal_subdomain_key on public.organizations(portal_subdomain);
create trigger assign_cooperative_subdomain before insert or update of portal_subdomain on public.organizations for each row execute function private.assign_cooperative_subdomain();
update public.organizations set portal_subdomain=null where portal_subdomain is null;
alter table public.organizations alter column portal_subdomain set not null;
alter table public.organizations add constraint organizations_portal_subdomain_format check(private.valid_cooperative_subdomain(portal_subdomain));
create table private.cooperative_portal_history (
 id uuid primary key default gen_random_uuid(),organization_id uuid not null references public.organizations(id) on delete cascade,
 actor_id uuid,previous_subdomain text,new_subdomain text not null,reason text not null,created_at timestamptz not null default now()
);
alter table private.cooperative_portal_history enable row level security;
revoke all on private.cooperative_portal_history from public,anon,authenticated;
grant select,insert on private.cooperative_portal_history to service_role;
create function private.audit_cooperative_portal_change() returns trigger language plpgsql set search_path='' as $$
begin
 if old.portal_subdomain is distinct from new.portal_subdomain then
 insert into private.cooperative_portal_history(organization_id,actor_id,previous_subdomain,new_subdomain,reason)
 values(new.id,nullif(current_setting('app.portal_actor',true),'')::uuid,old.portal_subdomain,new.portal_subdomain,coalesce(nullif(current_setting('app.portal_reason',true),''),'Address assigned'));
 end if; return new;
end;$$;
revoke all on function private.audit_cooperative_portal_change() from public,anon,authenticated;
grant execute on function private.audit_cooperative_portal_change() to service_role;
create trigger audit_cooperative_portal_change after update of portal_subdomain on public.organizations for each row execute function private.audit_cooperative_portal_change();
create function public.update_cooperative_subdomain(p_org uuid,p_actor uuid,p_subdomain text,p_reason text) returns jsonb language plpgsql set search_path='' as $$
declare org public.organizations;
begin
 if not exists(select 1 from public.super_admins where user_id=p_actor and status='active') then raise exception 'Platform administrator required';end if;
 if not private.valid_cooperative_subdomain(p_subdomain) or length(trim(p_reason))<10 or length(p_reason)>1000 then raise exception 'Choose a valid address and record a correction reason';end if;
 select * into org from public.organizations where id=p_org for update;if not found then raise exception 'Cooperative not found';end if;
 perform set_config('app.portal_actor',p_actor::text,true);perform set_config('app.portal_reason',trim(p_reason),true);
 update public.organizations set portal_subdomain=p_subdomain,updated_at=now() where id=p_org returning * into org;
 return jsonb_build_object('success',true,'subdomain',org.portal_subdomain);
end;$$;
revoke all on function public.update_cooperative_subdomain(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.update_cooperative_subdomain(uuid,uuid,text,text) to service_role;
-- Existing privileges and row policies are retained. This column grants no browser writes.
notify pgrst,'reload schema';
commit;
