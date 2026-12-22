-- A new, empty register for verified external records. No wallet writes or scheduled jobs.
create table public.coop_operations (
 organization_id uuid not null references public.organizations(id),
 financial_mode text not null check (financial_mode in ('live','test')),
 seq bigint not null check(seq > 0),
 request_id uuid not null,
 actor_kind text not null check(actor_kind in ('owner','member')),
 actor_id uuid not null,
 kind text not null check(kind in ('price','issue','cycle','receipt','consent','revoke','payroll','gift','claim','accept','decline','settle','income','expense','reverse','meeting','open','attend','vote','close','cancel','proposal','dividend')),
 member_id uuid references public.members(id),
 parent_id uuid,
 amount bigint not null default 0 check(amount between 0 and 9007199254740991),
 reference text,
 debit text,
 credit text,
 details jsonb not null check(jsonb_typeof(details)='object'),
 created_at timestamptz not null default clock_timestamp(),
 primary key(organization_id,financial_mode,seq),
 unique(organization_id,financial_mode,request_id),
 foreign key(organization_id,financial_mode,parent_id) references public.coop_operations(organization_id,financial_mode,request_id),
 check((debit is null and credit is null) or (debit is not null and credit is not null and debit<>credit and amount>0)),
 check((debit is not null)=(kind in ('issue','receipt','payroll','gift','settle','income','expense','reverse','dividend') or (kind='close' and amount>0))),
 check((reference is not null)=(kind in ('issue','receipt','payroll','gift','settle','income','expense','dividend'))),
 check(actor_kind='owner' or (member_id is not null and actor_id=member_id))
);
create unique index coop_operations_receipts on public.coop_operations(organization_id,financial_mode,upper(reference)) where reference is not null;
create unique index coop_operations_ballot on public.coop_operations(organization_id,financial_mode,parent_id,member_id,kind) where kind in ('attend','vote','dividend');
create unique index coop_operations_cycle on public.coop_operations(organization_id,financial_mode,(details->>'month')) where kind='cycle';
create index coop_operations_member on public.coop_operations(organization_id,financial_mode,member_id,seq);
alter table public.coop_operations enable row level security;
revoke all on public.coop_operations from public,anon,authenticated,service_role;
grant select,insert on public.coop_operations to service_role;

-- The server derives a single event from the full register at p_version. A stale
-- read cannot post after another decision, vote, payment or consent revocation.
create function public.record_coop_operation(p_org uuid,p_mode text,p_actor uuid,p_role text,p_version bigint,p_id uuid,p_event jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 k text:=p_event->>'kind'; m uuid:=(p_event->>'member_id')::uuid;
 target uuid:=(p_event->>'parent_id')::uuid; d jsonb:=p_event->'details';
 n bigint; prior public.coop_operations%rowtype; pair text; expected text;
begin
 if p_org is null or p_role is null or p_actor is null or p_id is null or k is null or p_version is null then raise exception 'Incomplete request';end if;
 perform 1 from public.organizations where id=p_org and status in ('approved','active') for update;
 if not found or public.active_wallet_mode(p_org) is distinct from p_mode then raise exception 'Account or wallet mode changed. Refresh before continuing.';end if;
 if p_role='owner' then
  if k in ('claim','attend','vote','consent','revoke') or not exists(select 1 from public.organization_admins where organization_id=p_org and status='active' and user_id=p_actor) then raise exception 'Owner action unavailable';end if;
 elsif p_role='member' then
  if k not in ('claim','attend','vote','consent','revoke') or m is distinct from p_actor then raise exception 'Member action unavailable';end if;
 else raise exception 'Access denied';end if;
 if m is not null then
  perform 1 from public.members where organization_id=p_org and id=m and status in ('active','approved') for share;
  if not found then raise exception 'Active member required';end if;
 end if;
 if k in ('issue','receipt','consent','revoke','payroll','gift','claim','accept','decline','settle','attend','vote','dividend') and m is null then raise exception 'Member required';end if;
 select * into prior from public.coop_operations where organization_id=p_org and financial_mode=p_mode and request_id=p_id;
 if found then
  if prior.actor_id is distinct from p_actor or prior.actor_kind<>p_role or prior.kind<>k or prior.details<>d or prior.member_id is distinct from m or prior.parent_id is distinct from target or prior.amount is distinct from (p_event->>'amount')::bigint or prior.reference is distinct from (p_event->>'reference') then raise exception 'Request reference already used';end if;
  return jsonb_build_object('seq',prior.seq,'replayed',true);
 end if;
 select coalesce(max(seq),0) into n from public.coop_operations where organization_id=p_org and financial_mode=p_mode;
 -- Concurrent check-ins and votes for an unchanged, open ballot commute.
 -- The meeting must have been open at the reviewed version and remain open.
 if k in ('attend','vote') then
  if p_version>n or not exists(select 1 from public.coop_operations where organization_id=p_org and financial_mode=p_mode and parent_id=target and kind='open' and seq<=p_version)
    or exists(select 1 from public.coop_operations where organization_id=p_org and financial_mode=p_mode and parent_id=target and kind in ('close','cancel'))
    or not exists(select 1 from public.coop_operations where organization_id=p_org and financial_mode=p_mode and request_id=target and kind='meeting' and (details->'roster') ? m::text)
  then raise exception 'Voting is not open for this member';end if;
  if k='vote' and not exists(select 1 from public.coop_operations where organization_id=p_org and financial_mode=p_mode and parent_id=target and member_id=m and kind='attend' and seq<=p_version)
  then raise exception 'Check in before voting';end if;
 elsif n<>p_version then raise exception 'Records changed. Refresh and review the latest figures.';end if;
 if k in ('cycle','meeting') then
  if jsonb_typeof(d->'roster') is distinct from 'array' or jsonb_array_length(d->'roster')=0 or
   (select array_agg(id order by id) from public.members where organization_id=p_org and status in ('active','approved')) is distinct from
   (select array_agg(x::uuid order by x::uuid) from jsonb_array_elements_text(d->'roster') x)
  then raise exception 'The membership list changed. Refresh first.';end if;
 end if;
 pair:=(p_event->>'debit')||'/'||(p_event->>'credit');
 expected:=case k when 'issue' then 'bank/shares' when 'receipt' then 'bank/dues' when 'payroll' then 'bank/dues' when 'gift' then 'bank/welfare' when 'settle' then 'welfare/bank' when 'income' then 'bank/income' when 'expense' then 'expense/bank' when 'dividend' then 'payable/bank' when 'close' then case when (p_event->>'amount')::bigint>0 then 'allocation/payable' end when 'reverse' then (select credit||'/'||debit from public.coop_operations where organization_id=p_org and financial_mode=p_mode and request_id=target and kind in ('income','expense') and amount=(p_event->>'amount')::bigint) end;
 if pair is distinct from expected then raise exception 'Invalid journal accounts';end if;
 insert into public.coop_operations(organization_id,financial_mode,seq,request_id,actor_kind,actor_id,kind,member_id,parent_id,amount,reference,debit,credit,details)
 values(p_org,p_mode,n+1,p_id,p_role,p_actor,k,m,target,(p_event->>'amount')::bigint,p_event->>'reference',p_event->>'debit',p_event->>'credit',d);
 return jsonb_build_object('seq',n+1,'replayed',false);
exception when unique_violation then raise exception 'Duplicate period, vote or payment reference. Refresh and check the register.';
end $$;
revoke all on function public.record_coop_operation(uuid,text,uuid,text,bigint,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.record_coop_operation(uuid,text,uuid,text,bigint,uuid,jsonb) to service_role;
