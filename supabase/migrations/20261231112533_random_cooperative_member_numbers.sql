-- IDs identify a membership. Authentication continues to require its credentials.
-- Keep a receipt for each random number even when an unused membership is deleted.
-- These reservations contain no member data other than the issued code.
create table public.cooperative_number_reservations (
  code text primary key,
  organization_id uuid not null references public.organizations(id) on delete cascade
);
create index cooperative_number_reservations_org on public.cooperative_number_reservations(organization_id);
alter table public.cooperative_number_reservations enable row level security;
revoke all on public.cooperative_number_reservations from public, anon, authenticated, service_role;
grant insert, select on public.cooperative_number_reservations to service_role;

create or replace function public.assign_cooperative_member_number()
returns trigger language plpgsql security invoker set search_path='' as $$
declare
  label text;
  stem text;
  reserved text;
  suffix text := '';
  attempt integer := 0;
  part integer;
  issued bigint;
  width integer;
  digits text;
  candidate text;
begin
  -- Take the same lock as enrolment capacity checks and import confirmation.
  select o.name into strict label from public.organizations o
    where o.id = new.organization_id for update;
  select n.prefix into reserved from public.cooperative_member_numbers n
    where n.organization_id = new.organization_id;
  if not found then
    stem := public.cooperative_member_prefix(label);
    -- The first issuer keeps the stem. Namesakes get A, B, ... AA, AB, ...
    loop
      insert into public.cooperative_member_numbers(organization_id,prefix)
        values(new.organization_id,stem || suffix)
        on conflict(prefix) do nothing returning prefix into reserved;
      exit when found;
      attempt := attempt + 1;
      part := attempt;
      suffix := '';
      while part > 0 loop
        part := part - 1;
        suffix := chr(65 + part % 26) || suffix;
        part := part / 26;
      end loop;
    end loop;
  end if;

  -- Keep the historical count for capacity planning. Never display it as an ID.
  update public.cooperative_member_numbers set last_number=last_number+1
    where organization_id=new.organization_id returning last_number into strict issued;
  width := greatest(6, length(issued::text));
  attempt := 0;
  loop
    -- Use six mixed digits without zero padding. If the pool becomes crowded,
    -- widen the suffix instead of failing an otherwise valid enrolment.
    if attempt >= 32 then
      width := width + 1;
      attempt := 0;
    end if;
    attempt := attempt + 1;
    digits := (1 + floor(random()*9)::integer)::text;
    for i in 2..width loop
      digits := digits || floor(random()*10)::integer::text;
    end loop;
    continue when digits = repeat(left(digits,1),width)
      or position(digits in '01234567890123456789') > 0
      or position(digits in '98765432109876543210') > 0;
    candidate := reserved || digits;
    -- Old explicit identifiers and imported profiles predate the reservation table.
    continue when exists(select 1 from public.members m where m.member_id=candidate);
    insert into public.cooperative_number_reservations(code,organization_id)
      values(candidate,new.organization_id) on conflict(code) do nothing;
    if found then
      new.member_id := candidate;
      return new;
    end if;
  end loop;
end
$$;
revoke all on function public.assign_cooperative_member_number() from public, anon, authenticated;
grant execute on function public.assign_cooperative_member_number() to service_role;
