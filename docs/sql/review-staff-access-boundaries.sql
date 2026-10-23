-- Approved by the user on 2026-10-23. Applied through the canonical migration below; do not run twice.
-- See supabase/migrations/20261023173435_approved_staff_access_boundaries.sql
-- The server verifies staff session, role, MFA, licence and seat on every staff API.
-- Browser credentials must never bypass that boundary through table or view writes.
create schema if not exists private;
revoke all on schema private from public,anon;
grant usage on schema private to authenticated,service_role;
create function private.console_platform_read() returns boolean language sql stable security definer set search_path='' as $$
 select (select auth.jwt()->>'aal')='aal2' and exists(select 1 from public.super_admins s join auth.users u on u.id=s.user_id where s.user_id=(select auth.uid()) and s.status='active' and u.email_confirmed_at is not null)
$$;
create function private.console_org_read(p_org uuid) returns boolean language sql stable security definer set search_path='' as $$
 select private.console_platform_read() or exists(
 select 1 from public.organization_admins a join auth.users u on u.id=a.user_id
 where a.organization_id=p_org and a.user_id=(select auth.uid()) and a.status='active' and u.email_confirmed_at is not null
 and (not exists(select 1 from auth.mfa_factors f where f.user_id=u.id and f.status='verified') or (select auth.jwt()->>'aal')='aal2'))
$$;
revoke all on function private.console_platform_read(),private.console_org_read(uuid) from public,anon;
grant execute on function private.console_platform_read(),private.console_org_read(uuid) to authenticated,service_role;
do $$ declare t record; pol record; predicate text; begin
 for t in select c.relname,c.relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p') loop
  execute format('revoke insert,update,delete,truncate,references,trigger on public.%I from public,anon,authenticated',t.relname);
  execute format('grant all on public.%I to service_role',t.relname);
  -- Preserve intentionally private server-only tables; secure the legacy tables that had RLS disabled.
  if not t.relrowsecurity or has_table_privilege('anon',format('public.%I',t.relname),'SELECT') or has_table_privilege('authenticated',format('public.%I',t.relname),'SELECT') then
   execute format('alter table public.%I enable row level security',t.relname);
   for pol in select policyname from pg_policies where schemaname='public' and tablename=t.relname loop
    execute format('drop policy %I on public.%I',pol.policyname,t.relname);
   end loop;
   execute format('revoke select on public.%I from public,anon,authenticated',t.relname);
   predicate:='private.console_platform_read()';
   if t.relname='organizations' then predicate:='private.console_org_read(id)';
   elsif t.relname='organization_admins' then predicate:='user_id=(select auth.uid()) or private.console_org_read(organization_id)';
   elsif t.relname='super_admins' then predicate:='user_id=(select auth.uid()) or private.console_platform_read()';
   elsif t.relname='cooperative_users' then predicate:='user_id=(select auth.uid()) or private.console_org_read(organization_id)';
   elsif exists(select 1 from information_schema.columns where table_schema='public' and table_name=t.relname and column_name='organization_id') then predicate:='private.console_org_read(organization_id)';
   end if;
   -- PIN material and deleted-account archives remain server-only.
   if t.relname not in ('member_pins','deleted_organizations_archive','coopeasy_admins_archived') then
    execute format('grant select on public.%I to authenticated',t.relname);
    execute format('create policy console_scoped_read on public.%I for select to authenticated using (%s)',t.relname,predicate);
   end if;
  end if;
 end loop;
 for t in select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='v' loop
  execute format('alter view public.%I set (security_invoker=true)',t.relname);
  execute format('revoke all on public.%I from public,anon,authenticated',t.relname);
  execute format('grant select on public.%I to service_role',t.relname);
 end loop;
end $$;

