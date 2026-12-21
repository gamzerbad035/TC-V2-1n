-- Dated reference records only. Never post these numbers to operating ledgers.
create table public.cooperative_record_batches (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  imported_by uuid not null,
  as_of date not null,
  created_at timestamptz not null default now(),
  created_count integer not null default 0 check(created_count>=0),
  matched_count integer not null default 0 check(matched_count>=0),
  skipped_count integer not null default 0 check(skipped_count>=0),
  unique (organization_id,id,as_of)
);
create index cooperative_record_batches_recent on public.cooperative_record_batches(organization_id,created_at desc);
create table public.cooperative_historical_records (
  organization_id uuid not null,
  batch_id uuid not null,
  as_of date not null,
  member_id uuid not null references public.members(id) on delete cascade,
  legacy_id text not null check (length(legacy_id) between 1 and 60),
  line integer not null check(line>1),
  created_member boolean not null,
  savings_ngn numeric(13,2) check(savings_ngn>=0),
  contributions_ngn numeric(13,2) check(contributions_ngn>=0),
  outstanding_loan_ngn numeric(13,2) check(outstanding_loan_ngn>=0),
  primary key(organization_id,member_id,as_of),
  foreign key(organization_id,batch_id,as_of) references public.cooperative_record_batches(organization_id,id,as_of) on delete cascade
);
create unique index cooperative_legacy_reference on public.cooperative_historical_records(organization_id,upper(legacy_id),as_of);
create unique index cooperative_record_line on public.cooperative_historical_records(batch_id,line);
alter table public.cooperative_record_batches enable row level security;
alter table public.cooperative_historical_records enable row level security;
revoke all on public.cooperative_record_batches,public.cooperative_historical_records from public,anon,authenticated,service_role;
grant select,insert on public.cooperative_record_batches,public.cooperative_historical_records to service_role;
grant update(created_count,matched_count,skipped_count) on public.cooperative_record_batches to service_role;

-- A null p_confirm is read-only. On confirmation the server sends the exact
-- set of row numbers shown as ready. If anything changed, roll back the batch.
create function public.cooperative_import_records(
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
          loop
            code:='MEM'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,6));
            exit when not exists(select 1 from public.members where member_id=code);
          end loop;
          -- No password, wallet, invitation or account activation during import.
          insert into public.members(organization_id,member_id,first_name,last_name,full_name,email,phone,status)
          values(p_org,code,v->>2,v->>3,concat(v->>2,' ',v->>3),v->>4,v->>5,'pending') returning id into target;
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
