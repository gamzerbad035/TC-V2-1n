-- Existing public IDs and the UUIDs referenced by the ledger remain untouched.
create table public.cooperative_member_numbers (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  prefix text not null unique check (prefix ~ '^[A-Z]+$'),
  last_number bigint not null default 0 check (last_number >= 0)
);
alter table public.cooperative_member_numbers enable row level security;
revoke all on public.cooperative_member_numbers from public, anon, authenticated, service_role;
grant select, insert, update on public.cooperative_member_numbers to service_role;

create function public.cooperative_member_prefix(label text)
returns text language sql immutable security invoker set search_path='' as $$
  select coalesce(nullif(left(split_part(regexp_replace(
    btrim(regexp_replace(upper(coalesce(label,'')), '[^A-Z]+', ' ', 'g')),
    '^THE ', ''), ' ', 1), 8), ''), 'COOP')
$$;
revoke all on function public.cooperative_member_prefix(text) from public, anon, authenticated;
grant execute on function public.cooperative_member_prefix(text) to service_role;

create function public.assign_cooperative_member_number()
returns trigger language plpgsql security invoker set search_path='' as $$
declare
  label text;
  stem text;
  reserved text;
  suffix text := '';
  attempt integer := 0;
  part integer;
  serial_text text;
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

  loop
    update public.cooperative_member_numbers
      set last_number = last_number + 1 where organization_id = new.organization_id
      returning last_number::text into strict serial_text;
    new.member_id := reserved || lpad(serial_text, greatest(6,length(serial_text)), '0');
    exit when not exists(select 1 from public.members m where m.member_id = new.member_id);
  end loop;
  return new;
end
$$;
revoke all on function public.assign_cooperative_member_number() from public, anon, authenticated;
grant execute on function public.assign_cooperative_member_number() to service_role;

create trigger assign_cooperative_member_number before insert on public.members
  for each row when (new.member_id is null or btrim(new.member_id) = '')
  execute function public.assign_cooperative_member_number();

-- Both import confirmation and individual enrolment use the same transactional allocator.
create or replace function public.cooperative_import_records(
  p_org uuid, p_actor uuid, p_as_of date, p_rows jsonb, p_total integer, p_confirm integer[] default null
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  o public.organizations%rowtype;
  item jsonb; v jsonb; problem text; existing public.members%rowtype;
  target uuid; code text; is_new boolean; batch uuid;
  ready integer[]:='{}'; report jsonb:='[]'; n integer; added integer:=0;
  capacity integer; used integer; digits text;
begin
  if p_as_of is null or p_as_of < date '1800-01-01' or p_as_of>(now() at time zone 'Africa/Lagos')::date
    or p_rows is null or jsonb_typeof(p_rows)<>'array' or p_total is null
    or p_total not between 1 and 250 or jsonb_array_length(p_rows)>p_total then
    raise exception 'invalid_import';
  end if;
  if not exists(select 1 from public.organization_admins where organization_id=p_org and user_id=p_actor and status='active')
    then raise exception 'import_denied'; end if;
  if p_confirm is not null then
    perform 1 from public.organizations where id=p_org for update;
  end if;
  select * into o from public.organizations where id=p_org and status in ('active','approved')
    and subscription_status in ('active','trial') and subscription_end_date>now();
  if not found then raise exception 'import_denied'; end if;
  capacity:=case when o.subscription_plan='trial' then 10
    when o.subscription_plan in ('basic_monthly','basic_annual') then 100
    when o.subscription_plan in ('standard_monthly','standard_annual') then 500
    when o.subscription_plan in ('premium_monthly','premium_annual') then null
    else 0 end;
  select count(*) into used from public.members where organization_id=p_org;
  if p_confirm is not null then
    insert into public.cooperative_record_batches(organization_id,imported_by,as_of)
      values(p_org,p_actor,p_as_of) returning id into batch;
  end if;
  for item in select value from jsonb_array_elements(p_rows) loop
    n:=(item->>'line')::int;
    v:=item->'cells';
    if jsonb_array_length(v)<>9 or n is null or n<2 or nullif(v->>0,'') is null or nullif(v->>4,'') is null
      then raise exception 'invalid_import'; end if;
    target:=null; code:=null; problem:=null;
    is_new:=(v->>1)='';
    digits:=regexp_replace(regexp_replace(v->>5,'[^0-9]','','g'),'^234([0-9]{10})$','0\1');
    if not is_new then
      select * into existing from public.members where organization_id=p_org and member_id=v->>1;
      if not found or lower(trim(existing.email))<>v->>4 then
        problem:='Member ID and email must match the same member in this cooperative.';
      elsif existing.status not in ('active','approved','pending') then
        problem:='This member is not eligible for import. Review their status first.';
      elsif lower(trim(existing.full_name))<>lower(concat(v->>2,' ',v->>3))
        or (existing.phone is not null and regexp_replace(regexp_replace(existing.phone,'[^0-9]','','g'),'^234([0-9]{10})$','0\1')<>digits) then
        problem:='Name or phone differs from the member profile. Check both before importing.';
      else
        target:=existing.id; code:=existing.member_id;
      end if;
    elsif exists(select 1 from public.members where organization_id=p_org and
      (lower(trim(email))=v->>4 or regexp_replace(regexp_replace(phone,'[^0-9]','','g'),'^234([0-9]{10})$','0\1')=digits)) then
      problem:='Email or phone already in use. Check the existing profile and supply its Member ID.';
    elsif used+added>=capacity then
      problem:='Member limit reached. Review your plan before adding more members.';
    end if;
    if problem is null and exists(select 1 from public.cooperative_historical_records h
      where h.organization_id=p_org and (upper(h.legacy_id)=upper(v->>0) or h.member_id=target)
      and (h.as_of=p_as_of or h.member_id is distinct from target or upper(h.legacy_id)<>upper(v->>0))) then
      problem:='Already recorded for this date or legacy ID linked to another profile. Check import history.';
    end if;
    if problem is null then
      ready:=array_append(ready,n);
      if is_new then added:=added+1; end if;
      if batch is not null then
        if is_new then
          -- No password, wallet, invitation or account activation during import.
          insert into public.members(organization_id,first_name,last_name,full_name,email,phone,status)
          values(p_org,v->>2,v->>3,concat(v->>2,' ',v->>3),v->>4,v->>5,'pending') returning id,member_id into target,code;
        end if;
        insert into public.cooperative_historical_records(organization_id,batch_id,as_of,member_id,legacy_id,line,created_member,
          savings_ngn,contributions_ngn,outstanding_loan_ngn)
        values(p_org,batch,p_as_of,target,v->>0,n,is_new,nullif(v->>6,'')::numeric,nullif(v->>7,'')::numeric,nullif(v->>8,'')::numeric);
      end if;
    end if;
    report:=report||jsonb_build_object('line',n,'error',coalesce(problem,''),'memberId',code,
      'action',case when problem is null then case when is_new then 'new' else 'match' end end);
  end loop;
  if batch is not null then
    if cardinality(ready)=0 or ready<>p_confirm then raise exception 'stale_import'; end if;
    update public.cooperative_record_batches set created_count=added,matched_count=cardinality(ready)-added,
      skipped_count=p_total-cardinality(ready) where id=batch;
  end if;
  return jsonb_build_object('batch',batch,'rows',report);
end
$$;
revoke all on function public.cooperative_import_records(uuid,uuid,date,jsonb,integer,integer[]) from public,anon,authenticated;
grant execute on function public.cooperative_import_records(uuid,uuid,date,jsonb,integer,integer[]) to service_role;
