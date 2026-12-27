-- Apply after loan_lifecycle.sql and coop_operations.sql. No changes to existing
-- accounts, loans, repayments, guarantees, balances or mandates.
alter table public.loan_types add column guarantee_limit numeric(15,2) not null default 0 check(guarantee_limit>=0);
alter table public.loan_cases add column guarantee_limit numeric(15,2) not null default 0;
create function public.capture_guarantee_limit() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 select t.guarantee_limit into strict new.guarantee_limit from public.loans l join public.loan_types t on t.id=l.loan_type_id and t.organization_id=l.organization_id
  where l.id=new.loan_id and l.organization_id=new.organization_id;
 return new;
end $$;
revoke all on function public.capture_guarantee_limit() from public,anon,authenticated;
grant execute on function public.capture_guarantee_limit() to service_role;
create trigger capture_guarantee_terms before insert on public.loan_cases for each row execute function public.capture_guarantee_limit();
create table public.member_identity_reviews (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 member_id uuid not null references public.members(id) on delete cascade,
 requested_at timestamptz not null default now(),
 state text not null default 'pending' check (state in ('pending','verified','retry','invalidated')),
 reviewed_by uuid, reviewed_at timestamptz, expires_at timestamptz, invalidated_at timestamptz,
 method text not null default 'in_person' check(method in ('in_person','prembly')),
 provider_session text unique,
 check((method='in_person')=(provider_session is null)),
 check(state<>'verified' or (reviewed_at is not null and reviewed_by is not null and expires_at is not null and expires_at>reviewed_at))
);
alter table public.member_identity_reviews enable row level security;
revoke all on public.member_identity_reviews from public,anon,authenticated,service_role;
grant select,insert,update on public.member_identity_reviews to service_role;
create unique index identity_one_pending on public.member_identity_reviews(organization_id,member_id) where state='pending';
create index identity_latest on public.member_identity_reviews(organization_id,member_id,requested_at desc);
create index identity_inbox on public.member_identity_reviews(organization_id,requested_at) where state='pending';

create function public.member_identity_current(p_org uuid,p_member uuid)
returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select from public.member_identity_reviews where organization_id=p_org and member_id=p_member and state='verified' and expires_at>now())
$$;
create function public.member_identity_action(p_org uuid,p_actor uuid,p_kind text,p_action text,p_review uuid default null,p_session text default null)
returns uuid language plpgsql security invoker set search_path='' as $$
declare m public.members%rowtype; result uuid; who uuid;
begin
 if p_kind='member' and p_action='request' then
   who:=p_actor;
 elsif p_kind='owner' and p_action in ('verify','retry') then
   perform 1 from public.organization_admins where organization_id=p_org and user_id=p_actor and status='active' for share;
   if not found then raise exception 'Active cooperative administrator required.';end if;
   select member_id into who from public.member_identity_reviews where id=p_review and organization_id=p_org and state='pending';
   if not found then raise exception 'Request changed. Refresh the queue.';end if;
 else raise exception 'Invalid identity action.';end if;
 select * into m from public.members where id=who and organization_id=p_org and status in ('approved','active') for update;
 if not found then raise exception 'Active member required.';end if;
 if p_kind='member' then
   if public.member_identity_current(p_org,who) then raise exception 'Identity already verified.';end if;
   select id into result from public.member_identity_reviews where organization_id=p_org and member_id=who and state='pending';
   if found then return result;end if;
   insert into public.member_identity_reviews(organization_id,member_id,method,provider_session)
     values(p_org,who,case when p_session is null then 'in_person' else 'prembly' end,p_session) returning id into result;
 else
   if p_actor=m.user_id or exists(select from public.organization_admins where user_id=p_actor and organization_id=p_org and lower(trim(email))=lower(trim(m.email))) then
     raise exception 'A different administrator must verify this member.';
   end if;
   update public.member_identity_reviews set state=case when p_action='verify' then 'verified' else 'retry' end,
    reviewed_at=now(),reviewed_by=p_actor,expires_at=case when p_action='verify' then now()+interval '1 year' end
    where id=p_review and organization_id=p_org and member_id=who and state='pending' returning id into result;
   if not found then raise exception 'Request changed. Refresh the queue.';end if;
 end if;
 return result;
end $$;

create function public.invalidate_member_identity() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if row(new.organization_id,new.user_id,new.full_name,new.email,new.date_of_birth,new.phone,new.bank_account_name,new.bank_account_number,new.bank_code,new.bank_name,new.status)
 is distinct from row(old.organization_id,old.user_id,old.full_name,old.email,old.date_of_birth,old.phone,old.bank_account_name,old.bank_account_number,old.bank_code,old.bank_name,old.status) then
   update public.member_identity_reviews set state='invalidated',invalidated_at=now()
    where organization_id=old.organization_id and member_id=old.id and state in ('verified','pending');
 end if;
 return new;
end $$;
create trigger member_identity_changed after update of organization_id,user_id,full_name,email,date_of_birth,phone,bank_account_name,bank_account_number,bank_code,bank_name,status on public.members
for each row execute function public.invalidate_member_identity();

create function public.lending_identity_check() returns trigger language plpgsql security invoker set search_path='' as $$
declare who uuid; t text; cap numeric; committed numeric; proposed numeric;
begin
 if tg_table_name='loan_guarantor_approvals' then
    if new.approval_status is distinct from 'approved' then return new; end if;
    who:=new.guarantor_member_id;
    -- Serialise concurrent promises by the same guarantor. Count the full
    -- outstanding balance once per guaranteed loan, including pending offers.
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(who::text,10));
    select c.guarantee_limit,l.total_amount into strict cap,proposed from public.loan_cases c join public.loans l on l.id=c.loan_id
      where c.loan_id=new.loan_id and c.organization_id=new.organization_id and l.organization_id=new.organization_id;
    if cap>0 then
      select coalesce(sum(l.balance),0) into committed from public.loans l where l.organization_id=new.organization_id
        and l.id<>new.loan_id and l.status in ('pending','approved','active','disbursed','defaulted') and exists(
           select from public.loan_guarantor_approvals g where g.loan_id=l.id and g.organization_id=l.organization_id
           and g.guarantor_member_id=who and g.approval_status='approved');
      if committed+proposed>cap then raise exception 'This guarantee would exceed your cooperative’s guarantee limit.'; end if;
    end if;
 elsif tg_table_name='loans' then
    if new.loan_type_id is null then return new;end if;
    if tg_op='INSERT' and new.status='pending' then
      select subscription_plan into t from public.organizations where id=new.organization_id and status in ('active','approved') and subscription_status='active' and subscription_end_date>now() for share;
      if t is null or t not in ('standard_monthly','standard_annual','premium_monthly','premium_annual') then
        raise exception 'Online applications require an active Standard or Premium plan.';end if;
    elsif tg_op='UPDATE' and old.status='approved' and new.status='disbursed' then
      perform 1 from public.members m join public.loan_guarantor_approvals g on m.id=g.guarantor_member_id and m.organization_id=g.organization_id
       where g.organization_id=new.organization_id and g.loan_id=new.id and g.approval_status='approved' order by m.id for share of m;
      if exists(select from public.loan_guarantor_approvals g where g.organization_id=new.organization_id and g.loan_id=new.id
        and g.approval_status='approved' and not public.member_identity_current(g.organization_id,g.guarantor_member_id)) then
        raise exception 'Refresh guarantor identity checks before funding.';end if;
    else return new;end if;
    who:=new.member_id;
 end if;
 perform 1 from public.members where id=who and organization_id=new.organization_id and status in ('active','approved') for share;
 if not found or not public.member_identity_current(new.organization_id,who) then
    raise exception 'Complete member identity verification in My loans first.';end if;
 return new;
end $$;
create trigger check_borrower_identity before insert or update of status on public.loans for each row execute function public.lending_identity_check();
create trigger check_guarantor_identity before insert or update of approval_status on public.loan_guarantor_approvals for each row execute function public.lending_identity_check();
revoke all on function public.member_identity_current(uuid,uuid),public.member_identity_action(uuid,uuid,text,text,uuid,text),public.invalidate_member_identity(),public.lending_identity_check() from public,anon,authenticated;
grant execute on function public.member_identity_current(uuid,uuid),public.member_identity_action(uuid,uuid,text,text,uuid,text),public.invalidate_member_identity(),public.lending_identity_check() to service_role;
