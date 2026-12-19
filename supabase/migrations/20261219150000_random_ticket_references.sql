-- Preserve existing references and the same foreign keys for email and manual tickets.
create function public.assign_desk_reference() returns trigger language plpgsql security invoker set search_path='' as $$
declare candidate bigint;
begin
 for attempt in 1..32 loop
   candidate := 100000000 + (('x' || substr(replace(gen_random_uuid()::text,'-',''),1,10))::bit(40)::bigint % 900000000);
   if pg_try_advisory_xact_lock(8437,candidate::int) and not exists (select 1 from public.desk_tickets where id=candidate) then
     new.id := candidate;
     return new;
   end if;
 end loop;
 raise exception 'Could not allocate a ticket reference';
end $$;
revoke all on function public.assign_desk_reference() from public,anon,authenticated;
create trigger desk_random_reference before insert on public.desk_tickets for each row execute function public.assign_desk_reference();
