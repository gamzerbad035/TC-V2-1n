-- Preserve existing balances and status history. Old loans have no implicit mandate.
alter table public.loan_types
  add column membership_months integer not null default 0 check (membership_months between 0 and 600),
  add column savings_floor numeric(15,2) not null default 0 check (savings_floor >= 0),
  add column savings_multiple numeric(8,2) not null default 0 check (savings_multiple >= 0),
  add column open_limit integer not null default 1 check (open_limit between 1 and 20),
  add column grace_days integer not null default 0 check (grace_days between 0 and 90),
  add column independent_review boolean not null default false;

create table public.loan_cases (
 loan_id uuid primary key references public.loans(id) on delete cascade,
 organization_id uuid not null references public.organizations(id),
 member_id uuid not null references public.members(id),
 terms jsonb not null,
 eligibility jsonb not null,
 guarantors integer not null check(guarantors between 0 and 2),
 grace_days integer not null,
 independent_review boolean not null,
 assessed_by uuid, assessment text, assessed_at timestamptz,
 accepted_at timestamptz, authorised_by uuid, authorised_at timestamptz,
 funded_by uuid, funded_at timestamptz,
 schedule jsonb, revision uuid not null default gen_random_uuid(),
 mandate uuid, consented_at timestamptz, revoked_at timestamptz,
 proposal jsonb, review_reason text,
 created_at timestamptz not null default now()
);
create index loan_cases_owner on public.loan_cases(organization_id,member_id);
create table public.loan_events (
 id uuid primary key default gen_random_uuid(), loan_id uuid not null references public.loans(id) on delete cascade,
 organization_id uuid not null, actor_id uuid, actor_kind text not null, action text not null,
 details jsonb not null default '{}', created_at timestamptz not null default now()
);
create index loan_events_history on public.loan_events(organization_id,loan_id,created_at);
create table public.loan_collection_attempts (
 instalment_id uuid primary key references public.loan_repayment_schedules(id),
 loan_id uuid not null references public.loans(id), organization_id uuid not null,
 mandate uuid not null, scheduled_for date not null, amount numeric(15,2) not null check(amount>0),
 request_id uuid not null unique default gen_random_uuid(), result text not null, created_at timestamptz not null default now(),
 unique(loan_id,scheduled_for)
);
create unique index loan_schedule_unique_number on public.loan_repayment_schedules(loan_id,installment_number);
create index loan_schedule_due on public.loan_repayment_schedules(due_date,loan_id) where status in ('pending','partial','overdue');
create index loan_guarantor_inbox on public.loan_guarantor_approvals(organization_id,guarantor_member_id);
alter table public.loan_cases enable row level security;
alter table public.loan_events enable row level security;
alter table public.loan_collection_attempts enable row level security;
revoke all on public.loan_cases,public.loan_events,public.loan_collection_attempts from public,anon,authenticated;
grant select,insert,update on public.loan_cases,public.loan_collection_attempts to service_role;
grant select,insert on public.loan_events to service_role;

-- One policy for the member preview and the locked application check.
create function public.loan_qualification(p_org uuid,p_member uuid,p_product uuid,p_amount numeric,p_months integer,p_except uuid default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare m public.members%rowtype; t public.loan_types%rowtype; savings numeric; totals jsonb;
 cap numeric; opened integer; previous numeric; failures text[]:='{}'; joined date;
begin
 select * into m from public.members where id=p_member and organization_id=p_org;
 if not found or m.status not in ('active','approved') then raise exception 'Active membership required.'; end if;
 select * into t from public.loan_types where id=p_product and organization_id=p_org and status='active';
 if not found then raise exception 'Choose an available loan product.'; end if;
 if p_amount is null or p_amount<=0 or p_amount<>round(p_amount,2) or p_months is null or p_months<1 then raise exception 'Check the loan amount and term.'; end if;
 totals:=public.member_dashboard_totals(p_member,p_org);
 savings:=coalesce((totals->>'personal_savings')::numeric,0)+coalesce((totals->>'programme_savings')::numeric,0);
 select count(*),coalesce(sum(balance),0) into opened,previous from public.loans where organization_id=p_org and member_id=p_member
  and id is distinct from p_except and status in ('approved','active','disbursed','defaulted');
 joined:=coalesce(m.date_joined,m.join_date,m.created_at) at time zone 'Africa/Lagos';
 cap:=t.max_amount;
 if t.savings_multiple>0 then cap:=least(cap,greatest(0,trunc(savings*t.savings_multiple-previous,2))); end if;
 if t.min_savings_percent>0 then cap:=least(cap,trunc(savings*100/t.min_savings_percent,2)); end if;
 if joined is null or joined+make_interval(months=>t.membership_months)>(now() at time zone 'Africa/Lagos')::date then
   failures:=array_append(failures,'Minimum membership is '||t.membership_months||' months.'); end if;
 if savings<t.savings_floor then failures:=array_append(failures,'Minimum savings required is ₦'||t.savings_floor||'.'); end if;
 if p_amount<t.min_amount or p_amount>cap then failures:=array_append(failures,'The product minimum is ₦'||t.min_amount||'. Your current limit is ₦'||cap||'.'); end if;
 if p_months not between t.min_duration_months and t.max_duration_months then failures:=array_append(failures,'Choose a term within the product range.'); end if;
 if opened>=t.open_limit then failures:=array_append(failures,'You have reached the open loan limit for this product.'); end if;
 if exists(select 1 from public.loans where member_id=p_member and organization_id=p_org and id is distinct from p_except and status in ('pending','defaulted'))
 then failures:=array_append(failures,'Resolve your pending application or default before applying.'); end if;
 if t.requires_collateral then failures:=array_append(failures,'Contact the cooperative for a collateral review.'); end if;
 return jsonb_build_object('isEligible',cardinality(failures)=0,'failedChecks',failures,'maxEligibleAmount',cap,
 'savings',savings,'opened',opened,'outstanding',previous,'joined',joined,'asOf',now(),'mode',public.active_wallet_mode(p_org));
end $$;

-- The server quote is saved once. No account is charged or credited on submission.
create function public.start_loan_case() returns trigger language plpgsql security invoker set search_path='' as $$
declare t public.loan_types%rowtype; q jsonb:=new.pricing_snapshot; checkup jsonb; g public.members%rowtype;
 n integer; entered_phone text; number_text text; previous uuid; rows jsonb:=q->'instalments';
begin
 if new.status<>'pending' or new.loan_type_id is null then return new; end if;
 perform 1 from public.members where id=new.member_id and organization_id=new.organization_id for update;
 select * into t from public.loan_types where id=new.loan_type_id and organization_id=new.organization_id and status='active' for share;
 if not found or q->>'version' is distinct from '1' or (q->>'productUpdated')::timestamptz is distinct from t.updated_at
 or new.interest_rate<>t.interest_rate or (q->>'annualRate')::numeric is distinct from t.interest_rate
 or (q->>'feeRate')::numeric is distinct from t.processing_fee_percent
 or q->>'method' is distinct from (case when t.interest_type='reducing' then 'reducing' else 'flat' end)
 or jsonb_array_length(rows) is distinct from new.duration_months or new.balance<>new.total_amount or new.amount_paid is distinct from 0
 or (select sum((r->>'totalAmount')::numeric) from jsonb_array_elements(rows) r) is distinct from new.total_amount
 or (select sum((r->>'principalAmount')::numeric) from jsonb_array_elements(rows) r) is distinct from new.loan_amount
 or exists(select from jsonb_array_elements(rows) with ordinality as a(r,i) where
    (r->>'installmentNumber')::int is distinct from i or (r->>'totalAmount')::numeric<=0
    or (r->>'totalAmount')::numeric is distinct from (r->>'principalAmount')::numeric+(r->>'interestAmount')::numeric+(r->>'feeAmount')::numeric)
 then raise exception 'The terms changed. Refresh the product and review your quote again.'; end if;
 checkup:=public.loan_qualification(new.organization_id,new.member_id,t.id,new.loan_amount,new.duration_months,new.id);
 if checkup->>'isEligible'<>'true' then raise exception '%',checkup->'failedChecks'->>0; end if;
 n:=greatest(t.num_guarantors_required,case when t.requires_guarantor then 1 else 0 end);
 insert into public.loan_cases(loan_id,organization_id,member_id,terms,eligibility,guarantors,grace_days,independent_review)
 values(new.id,new.organization_id,new.member_id,q,checkup,n,t.grace_days,t.independent_review);
 for i in 1..n loop
  entered_phone:=right(regexp_replace(case when i=1 then new.guarantor_phone else new.guarantor2_phone end,'[^0-9]','','g'),10);
  number_text:=btrim(q->'guarantorNumbers'->>(i-1));
  if (select count(*) from public.members where organization_id=new.organization_id and member_id=number_text)<>1 then raise exception 'Check your guarantor details with the cooperative.'; end if;
  select * into g from public.members where organization_id=new.organization_id and status in ('approved','active')
    and id<>new.member_id and id is distinct from previous and member_id=number_text and length(entered_phone)=10
    and right(regexp_replace(members.phone,'[^0-9]','','g'),10)=entered_phone for share;
  if not found then raise exception 'Check each guarantor’s member number and phone. Choose distinct active members of your cooperative.'; end if;
  previous:=g.id;
  insert into public.loan_guarantor_approvals(loan_id,organization_id,guarantor_name,guarantor_phone,guarantor_member_id,guarantor_type)
   values(new.id,new.organization_id,g.full_name,g.phone,g.id,case when i=1 then 'primary' else 'secondary' end);
 end loop;
 insert into public.loan_events(loan_id,organization_id,actor_kind,actor_id,action) values(new.id,new.organization_id,'member',new.member_id,'applied');
 return new;
end $$;
create trigger loan_case_opened after insert on public.loans for each row execute function public.start_loan_case();

create function public.guarantees_ready(p_loan uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select count(distinct g.guarantor_member_id)=c.guarantors from public.loan_cases c left join public.loan_guarantor_approvals g
 on g.loan_id=c.loan_id and g.organization_id=c.organization_id and g.approval_status='approved'
 and exists(select from public.members m where m.id=g.guarantor_member_id and m.organization_id=c.organization_id and m.status in ('active','approved'))
 where c.loan_id=p_loan group by c.guarantors
$$;

-- Both existing staff and owner decisions run through the same gate.
create function public.check_loan_decision() returns trigger language plpgsql security invoker set search_path='' as $$
declare c public.loan_cases%rowtype; ctx jsonb; reviewer uuid;
begin
 if old.status='pending' and new.status='approved' and old.loan_type_id is not null then
  select * into c from public.loan_cases where loan_id=old.id and organization_id=old.organization_id and member_id=old.member_id;
  if not found or not coalesce(public.guarantees_ready(old.id),false) then raise exception 'Complete guarantor verification in Loan management first.'; end if;
  ctx:=nullif(current_setting('trustcoop.loan_review',true),'')::jsonb;
  reviewer:=(ctx->>'actor_user_id')::uuid;
  if reviewer is null or c.assessed_by is null and not exists(select from public.staff_loan_assessments a
   where a.loan_id=old.id and a.organization_id=old.organization_id and recommendation='approve') then
   raise exception 'Record the credit assessment in Loan management before approval.'; end if;
  if c.independent_review and (c.assessed_by is null or c.assessed_by=reviewer) and not exists(
    select from public.staff_loan_assessments a join public.cooperative_users u on u.id=a.staff_id and u.organization_id=a.organization_id
    where a.loan_id=old.id and a.organization_id=old.organization_id and u.user_id<>reviewer and a.recommendation='approve' and u.status='active')
    then raise exception 'A different officer must complete the credit assessment.'; end if;
  new.committee_reviewed:=true; new.committee_reviewed_at:=now();
 end if;
 return new;
end $$;
create trigger loan_approval_gate before update of status on public.loans for each row execute function public.check_loan_decision();

-- Replace two legacy trigger bodies. Subtracting dates yields integer days.
create or replace function public.calculate_loan_overdue_days() returns trigger language plpgsql security invoker set search_path='' as $$
declare today date:=(now() at time zone 'Africa/Lagos')::date;
begin
 update public.loans l set (days_overdue,overdue_amount)=(
   select coalesce(max(today-s.due_date),0),coalesce(sum(s.total_amount-s.amount_paid),0)
   from public.loan_repayment_schedules s where s.loan_id=l.id and s.organization_id=l.organization_id
   and s.due_date<today and s.total_amount>s.amount_paid)
 where l.id=new.loan_id and l.organization_id=new.organization_id;
 return new;
end $$;
create or replace function public.update_loan_next_payment_date() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 update public.loans l set (next_payment_due_date,payments_made,payments_remaining)=(
 select min(s.due_date) filter(where s.total_amount>s.amount_paid),count(*) filter(where s.total_amount=s.amount_paid),
 count(*) filter(where s.total_amount>s.amount_paid) from public.loan_repayment_schedules s
 where s.loan_id=l.id and s.organization_id=l.organization_id)
 where l.id=new.loan_id and l.organization_id=new.organization_id;
 return new;
end $$;
drop trigger if exists trigger_calculate_overdue on public.loan_repayment_schedules;
drop trigger if exists trigger_update_loan_next_payment on public.loan_repayment_schedules;
create trigger trigger_calculate_overdue after insert or update on public.loan_repayment_schedules for each row execute function public.calculate_loan_overdue_days();
create trigger trigger_update_loan_next_payment after insert or update on public.loan_repayment_schedules for each row execute function public.update_loan_next_payment_date();

create function public.loan_schedule_copy(p_loan uuid) returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_agg(jsonb_build_array(s.id,s.installment_number,s.due_date,s.principal_amount,s.interest_amount,s.fee_amount,s.total_amount) order by s.installment_number)
 from public.loan_repayment_schedules s where s.loan_id=p_loan
$$;

create function public.loan_schedule_verified(p_loan uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select coalesce(c.schedule is not null and c.schedule=public.loan_schedule_copy(l.id)
 and l.pricing_snapshot=c.terms and c.accepted_at is not null and c.authorised_at is not null and c.authorised_by is not null and c.funded_by is not null and l.disbursement_date=c.funded_at and c.funded_at is not null
 and l.balance+l.amount_paid=l.total_amount and c.member_id=l.member_id and c.organization_id=l.organization_id
 and (select count(*)=l.duration_months and sum(s.total_amount)=l.total_amount and sum(s.principal_amount)=l.loan_amount
    and sum(s.amount_paid)=l.amount_paid and count(distinct s.due_date)=l.duration_months
    and bool_and(s.organization_id=l.organization_id and s.member_id=l.member_id and s.amount_paid is not null
      and s.amount_paid between 0 and s.total_amount and s.total_amount>0 and coalesce(s.late_fee,0)=0
      and s.status is not null and case when s.amount_paid=s.total_amount then s.status='paid'
         when s.amount_paid>0 then s.status='partial' else s.status in ('pending','overdue') end)
   from public.loan_repayment_schedules s where s.loan_id=l.id)
 and (select coalesce(sum(r.amount),0) from public.repayments r where r.loan_id=l.id and r.organization_id=l.organization_id)=l.amount_paid,false)
 from public.loans l join public.loan_cases c on l.id=c.loan_id where l.id=p_loan
$$;

-- The route fixes actor kind and ID from the session. Every change takes a loan lock.
create function public.loan_case_action(p_org uuid,p_loan uuid,p_actor uuid,p_kind text,p_action text,p_input jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 l public.loans%rowtype; c public.loan_cases%rowtype; g public.loan_guarantor_approvals%rowtype;
 w public.member_wallets%rowtype; cw public.cooperative_wallets%rowtype;
 note text:=btrim(coalesce(p_input->>'note','')); details jsonb:='{}'; today date:=(now() at time zone 'Africa/Lagos')::date;
 ref text:='LOAN-'||p_loan; borrower uuid; change_months integer; proposed jsonb; answer text;
begin
 if p_kind is null or p_actor is null or p_action is null or p_input is null then raise exception 'Missing loan action.'; end if;
 if p_kind='owner' then
  perform 1 from public.organization_admins where organization_id=p_org and user_id=p_actor and status='active' for share;
  if not found or p_action not in ('assess','authorise','fund','recovery','propose','cancel_plan') then raise exception 'Cooperative owner required.'; end if;
 elsif p_kind='member' then
  if p_action not in ('guarantee','decline_guarantee','accept','decline','enable','revoke','accept_plan','decline_plan','request_help') then raise exception 'Invalid member action.'; end if;
  perform 1 from public.members where organization_id=p_org and id=p_actor and status in ('active','approved') for share;
  if not found then raise exception 'Active membership required.'; end if;
 else raise exception 'Invalid user.'; end if;
 if p_action not in ('revoke','decline','decline_plan','decline_guarantee') then
  perform 1 from public.organizations where id=p_org and status in ('active','approved') and subscription_status in ('trial','active') and subscription_end_date>now() for share;
  if not found then raise exception 'Active cooperative subscription required.'; end if;
 end if;
 select member_id into borrower from public.loans where organization_id=p_org and id=p_loan;
 if p_action='fund' then
  perform 1 from public.members where id=borrower and organization_id=p_org and status in ('approved','active') for update;
  if not found then raise exception 'Active borrower required.'; end if;
 end if;
 select * into l from public.loans where organization_id=p_org and id=p_loan for update;
 if not found or (p_kind='member' and p_action not in ('guarantee','decline_guarantee') and p_actor<>l.member_id)
 then raise exception 'Loan unavailable.'; end if;
 select * into c from public.loan_cases where organization_id=p_org and loan_id=p_loan and member_id=l.member_id for update;
 if not found then raise exception 'This record needs cooperative review.'; end if;
 if p_action not in ('guarantee','decline_guarantee','revoke') and (p_input->>'revision') is distinct from c.revision::text
 then raise exception 'This loan has changed. Refresh and review it again.'; end if;
 if length(note)>1000 or (p_action in ('assess','authorise','recovery','propose','request_help') and length(note)<10)
 then raise exception 'Enter a note of 10 to 1,000 characters.'; end if;
 if length(note)>0 then details:=jsonb_build_object('note',note); end if;
 if p_action in ('guarantee','decline_guarantee') then
  if l.status<>'pending' or p_actor=l.member_id then raise exception 'Guarantee request closed.'; end if;
  select * into g from public.loan_guarantor_approvals where loan_id=l.id and organization_id=p_org
   and guarantor_member_id=p_actor and approval_status='pending' for update;
  if not found then raise exception 'Guarantee request unavailable or already answered.'; end if;
  answer:=case when p_action='guarantee' then 'approved' else 'declined' end;
  update public.loan_guarantor_approvals set approval_status=answer,
   approved_at=case when answer='approved' then now() end, declined_at=case when answer='declined' then now() end,updated_at=now() where id=g.id;
  if g.guarantor_type='primary' then
   update public.loans set guarantor_approved=answer='approved',guarantor_approved_at=case when answer='approved' then now() end where id=l.id;
  else
   update public.loans set guarantor2_approved=answer='approved',guarantor2_approved_at=case when answer='approved' then now() end where id=l.id;
  end if;
  details:=jsonb_build_object('total',l.total_amount,'months',l.duration_months);
 elsif p_action='assess' then
  if l.status<>'pending' or not coalesce(public.guarantees_ready(l.id),false) then raise exception 'Wait for all required guarantors before assessment.'; end if;
  update public.loan_cases set assessment=note,assessed_by=p_actor,assessed_at=now() where loan_id=l.id;
 elsif p_action in ('accept','decline','authorise','fund') then
  if l.status<>'approved' or c.funded_at is not null or l.pricing_snapshot is distinct from c.terms
   or l.balance<>l.total_amount or l.amount_paid is distinct from 0 or l.disbursement_date is not null
   or (select sum((r->>'totalAmount')::numeric) from jsonb_array_elements(c.terms->'instalments') r) is distinct from l.total_amount
   or (select sum((r->>'principalAmount')::numeric) from jsonb_array_elements(c.terms->'instalments') r) is distinct from l.loan_amount
   then raise exception 'An approved, unfunded offer is required.'; end if;
  if p_action='decline' then
   update public.loans set status='rejected',rejection_reason='Offer declined by member' where id=l.id;
  elsif p_action='accept' then
   if c.accepted_at is not null then raise exception 'Offer already accepted.'; end if;
   update public.loan_cases set accepted_at=now() where loan_id=l.id;
   details:=jsonb_build_object('total',l.total_amount,'months',l.duration_months,'destination','member_wallet','revision',c.revision);
  else
   if c.accepted_at is null or not coalesce(public.guarantees_ready(l.id),false) then raise exception 'Member acceptance and active guarantors required.'; end if;
   if public.active_wallet_mode(p_org)<>'live' or c.eligibility->>'mode' is distinct from 'live' then raise exception 'Live funding is unavailable for test accounts or applications.'; end if;
   if p_action='authorise' then
    if c.authorised_at is not null then raise exception 'Funding already authorised.'; end if;
    update public.loan_cases set authorised_by=p_actor,authorised_at=now() where loan_id=l.id;
    update public.loans set disbursement_authorized_at=now() where id=l.id;
   else
    if c.authorised_at is null or (p_input->>'amount')::numeric is distinct from l.loan_amount or l.loan_amount<=0
     or exists(select from public.loan_repayment_schedules where loan_id=l.id) then raise exception 'Confirm the authorised principal before funding.'; end if;
    select * into w from public.member_wallets where member_id=l.member_id and organization_id=p_org for update;
    if not found or w.balance is null then raise exception 'Member wallet is unavailable.'; end if;
    select * into cw from public.cooperative_wallets where organization_id=p_org for update;
    if not found or coalesce(cw.balance,0)<l.loan_amount then raise exception 'Insufficient cooperative wallet balance.'; end if;
    update public.cooperative_wallets set balance=cw.balance-l.loan_amount,total_loans_disbursed=coalesce(total_loans_disbursed,0)+l.loan_amount where id=cw.id;
    update public.member_wallets set balance=w.balance+l.loan_amount,updated_at=now() where id=w.id;
    insert into public.transactions(organization_id,member_id,loan_id,wallet_id,transaction_type,amount,balance_before,balance_after,status,payment_method,reference_number,description,metadata)
    values(p_org,null,l.id,cw.id,'loan_disbursement',l.loan_amount,cw.balance,cw.balance-l.loan_amount,'completed','internal',ref||'-COOP','Loan principal issued','{"direction":"debit","owner":"cooperative"}'),
    (p_org,l.member_id,l.id,w.id,'loan_disbursement',l.loan_amount,w.balance,w.balance+l.loan_amount,'completed','internal',ref,'Loan principal received','{"direction":"credit","owner":"member"}');
    update public.loans set status='disbursed',disbursement_date=now() where id=l.id;
    insert into public.loan_repayment_schedules(loan_id,organization_id,member_id,installment_number,due_date,principal_amount,interest_amount,fee_amount,total_amount,amount_paid,balance,status)
    select l.id,p_org,l.member_id,i,(today+make_interval(months=>i::int))::date,(r->>'principalAmount')::numeric,
     (r->>'interestAmount')::numeric,(r->>'feeAmount')::numeric,(r->>'totalAmount')::numeric,0,(r->>'balance')::numeric,'pending'
    from jsonb_array_elements(c.terms->'instalments') with ordinality as a(r,i);
    update public.loan_cases set funded_at=now(),funded_by=p_actor,schedule=public.loan_schedule_copy(l.id),revision=gen_random_uuid() where loan_id=l.id;
    if not coalesce(public.loan_schedule_verified(l.id),false) then raise exception 'Schedule validation failed. Funding reversed.'; end if;
    details:=jsonb_build_object('reference',ref,'amount',l.loan_amount,'schedule',public.loan_schedule_copy(l.id));
   end if;
  end if;
 elsif p_action='revoke' then
  update public.loan_cases set revoked_at=now(),mandate=null,revision=gen_random_uuid() where loan_id=l.id;
  details:=jsonb_build_object('mandate',c.mandate);
 elsif p_action in ('request_help','recovery') then
  if l.status not in ('disbursed','active','defaulted') then raise exception 'No outstanding loan.'; end if;
  if p_action='request_help' then update public.loan_cases set review_reason='Member requested assistance' where loan_id=l.id;
  else update public.loan_cases set review_reason=null where loan_id=l.id and review_reason='Member requested assistance'; end if;
 else
  if l.status not in ('disbursed','active','defaulted') or l.balance<=0 or not coalesce(public.loan_schedule_verified(l.id),false) then raise exception 'A verified outstanding schedule is required.'; end if;
  if p_action='enable' then
   if c.mandate is not null or c.proposal is not null or c.review_reason='Member requested assistance' or l.status='defaulted' or public.active_wallet_mode(p_org)<>'live'
    or exists(select from public.loan_repayment_schedules where loan_id=l.id and total_amount>amount_paid and due_date<=today)
   then raise exception 'Only future instalments on a current loan can be authorised. Resolve any due amounts first.'; end if;
   update public.loan_cases set mandate=c.revision,consented_at=now(),revoked_at=null,review_reason=null where loan_id=l.id;
   details:=jsonb_build_object('mandate',c.revision,'schedule',c.schedule,'scope','remaining amount on each due date only');
  elsif p_action='propose' then
   change_months:=(p_input->>'months')::integer;
   if c.proposal is not null or change_months is null or change_months not between 1 and 12 then raise exception 'Choose an extension of 1–12 months.'; end if;
   select jsonb_agg(jsonb_build_object('id',id,'number',installment_number,'old',due_date,'due',(due_date+make_interval(months=>change_months))::date,'amount',total_amount-amount_paid) order by installment_number)
    into proposed from public.loan_repayment_schedules where loan_id=l.id and amount_paid<total_amount;
   if (proposed->0->>'due')::date<=today then raise exception 'Choose an extension that moves all unpaid dates into the future.'; end if;
   details:=details||jsonb_build_object('dates',proposed,'months',change_months,'previous',c.schedule);
   update public.loan_cases set proposal=details,revision=gen_random_uuid(),mandate=null,revoked_at=now(),review_reason='Awaiting member response' where loan_id=l.id;
  elsif p_action in ('cancel_plan','accept_plan','decline_plan') then
   if c.proposal is null then raise exception 'No pending extension.'; end if;
   if p_action='accept_plan' then
    if (c.proposal->'dates'->0->>'due')::date<=today then raise exception 'This offer has expired. Ask for a revised plan.'; end if;
    update public.loan_repayment_schedules s set due_date=(r->>'due')::date,updated_at=now(),
      status=case when amount_paid>0 then 'partial' else 'pending' end,days_overdue=0
      from jsonb_array_elements(c.proposal->'dates') r where s.loan_id=l.id and s.id=(r->>'id')::uuid and s.amount_paid<s.total_amount;
   end if;
   details:=c.proposal;
   update public.loan_cases set proposal=null,schedule=public.loan_schedule_copy(l.id),revision=gen_random_uuid(),review_reason=null where loan_id=l.id;
  else raise exception 'Unknown loan action.'; end if;
 end if;
 insert into public.loan_events(loan_id,organization_id,actor_id,actor_kind,action,details)
 values(l.id,p_org,p_actor,p_kind,p_action,details);
 return jsonb_build_object('success',true,'member',l.member_id,'principal',l.loan_amount);
end $$;
CREATE OR REPLACE FUNCTION public.repay_member_loan(p_member_id uuid, p_organization_id uuid, p_loan_id uuid, p_amount numeric, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare l public.loans%rowtype; w public.member_wallets%rowtype; c public.cooperative_wallets%rowtype;
  previous public.wallet_repayment_requests%rowtype; result jsonb; reference text; unpaid numeric:=p_amount; portion numeric;
  s public.loan_repayment_schedules%rowtype; method text:='wallet';
begin
  if p_request_id is null then raise exception 'Request ID required';end if;
  if p_amount is null or p_amount <= 0 or p_amount::text in ('NaN','Infinity','-Infinity') or round(p_amount,2) <> p_amount then raise exception 'Invalid repayment amount'; end if;
  -- The member lock serializes retries across all their loans before checking idempotency.
  perform 1 from public.members where id=p_member_id and organization_id=p_organization_id and status in ('active','approved') for update;
  if not found then raise exception 'Member not active'; end if;
  select * into previous from public.wallet_repayment_requests where request_id = p_request_id;
  if found then
    if previous.member_id <> p_member_id or previous.loan_id <> p_loan_id or previous.amount <> p_amount then raise exception 'Request ID already used'; end if;
    return previous.result||jsonb_build_object('replayed',true);
  end if;
  select * into l from public.loans where id=p_loan_id and member_id=p_member_id and organization_id=p_organization_id for update;
  if not found or l.status not in ('active','disbursed','defaulted') then raise exception 'Loan not available for repayment'; end if;
  if p_amount > l.balance then raise exception 'Repayment exceeds remaining loan balance'; end if;
  if public.active_wallet_mode(p_organization_id)<>'live' then raise exception 'Repayments are unavailable in test mode.'; end if;
  perform 1 from public.loan_repayment_schedules where loan_id=l.id order by installment_number for update;
  if not coalesce(public.loan_schedule_verified(l.id),false) then raise exception 'Schedule requires cooperative review.'; end if;
  if exists(select from public.loan_collection_attempts a where a.request_id=p_request_id and a.loan_id=l.id and a.result='processing') then method:='auto_deduction'; end if;
  select * into w from public.member_wallets where member_id=p_member_id and organization_id=p_organization_id for update;
  if not found or coalesce(w.balance,0) < p_amount then raise exception 'Insufficient wallet balance'; end if;
  select * into c from public.cooperative_wallets where organization_id=p_organization_id for update;
  if not found then raise exception 'Cooperative wallet not found'; end if;
  reference := 'REP-' || p_request_id::text;
  update public.member_wallets set balance=w.balance-p_amount, total_withdrawals=coalesce(total_withdrawals,0)+p_amount, updated_at=now() where id=w.id;
  update public.cooperative_wallets set balance=coalesce(balance,0)+p_amount, total_repayments_received=coalesce(total_repayments_received,0)+p_amount, updated_at=now() where id=c.id;
  update public.loans set balance=l.balance-p_amount, amount_paid=coalesce(amount_paid,0)+p_amount,
    status=case when l.balance=p_amount then 'completed' else status end, last_payment_date=now(), updated_at=now() where id=l.id;
  insert into public.repayments(loan_id,organization_id,amount,payment_date,payment_method,reference_number)
    values(l.id,p_organization_id,p_amount,now(),method,reference);
  insert into public.transactions(organization_id,member_id,loan_id,wallet_id,transaction_type,amount,balance_before,balance_after,status,payment_method,reference_number,description,metadata)
    values(p_organization_id,p_member_id,l.id,w.id,'loan_repayment',p_amount,w.balance,w.balance-p_amount,'completed',method,reference,'Loan repayment from member wallet',jsonb_build_object('direction','debit'));
  -- Cooperative wallets have a separate ledger entry without member_id to avoid double-counting member history.
  insert into public.transactions(organization_id,loan_id,wallet_id,transaction_type,amount,balance_before,balance_after,status,payment_method,reference_number,description,metadata)
    values(p_organization_id,l.id,c.id,'loan_repayment',p_amount,c.balance,coalesce(c.balance,0)+p_amount,'completed',method,reference || '-COOP','Loan repayment received',jsonb_build_object('direction','credit'));
  for s in select * from public.loan_repayment_schedules where loan_id=l.id and amount_paid<total_amount order by installment_number loop
    exit when unpaid=0;
    portion:=least(unpaid,s.total_amount-s.amount_paid);
    update public.loan_repayment_schedules set amount_paid=s.amount_paid+portion,
      status=case when s.amount_paid+portion=s.total_amount then 'paid' else 'partial' end,
      paid_date=case when s.amount_paid+portion=s.total_amount then now() end,
      updated_at=now(),payment_reference=reference where id=s.id;
    unpaid:=unpaid-portion;
  end loop;
  if unpaid<>0 or not public.loan_schedule_verified(l.id) then raise exception 'Schedule requires cooperative review.'; end if;
  update public.loan_cases set proposal=null,review_reason=case when review_reason='Member requested assistance' and l.balance<>p_amount then review_reason end,revision=case when proposal is not null then gen_random_uuid() else revision end,
   mandate=case when l.balance=p_amount then null else mandate end where loan_id=l.id;
  insert into public.loan_events(loan_id,organization_id,actor_id,actor_kind,action,details)
  values(l.id,p_organization_id,case when method='wallet' then p_member_id end,case when method='wallet' then 'member' else 'system' end,
   case when p_amount=l.balance then 'cleared' else 'repayment' end,jsonb_build_object('reference',reference,'amount',p_amount,'method',method));
  result := jsonb_build_object('success',true,'newBalance',w.balance-p_amount,'remainingLoanBalance',l.balance-p_amount,'isFullyPaid',l.balance=p_amount,'reference',reference);
  insert into public.wallet_repayment_requests(request_id,member_id,loan_id,amount,result) values(p_request_id,p_member_id,p_loan_id,p_amount,result);
  return result;
end $function$;

-- One attempt per instalment. The database clock, not caller input, selects the due day.
create function public.collect_loan_instalment(p_instalment uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare s public.loan_repayment_schedules%rowtype; l public.loans%rowtype; c public.loan_cases%rowtype;
 today date:=(now() at time zone 'Africa/Lagos')::date; k uuid; due numeric; outcome text; receipt jsonb;
begin
 select * into s from public.loan_repayment_schedules where id=p_instalment;
 if not found or s.due_date<>today or s.amount_paid>=s.total_amount then return '{"status":"skipped"}'; end if;
 perform 1 from public.members where id=s.member_id and organization_id=s.organization_id and status in ('approved','active') for update;
 if not found then
  update public.loan_cases set review_reason='Check member status',mandate=null,revoked_at=now(),revision=gen_random_uuid() where loan_id=s.loan_id and member_id=s.member_id and organization_id=s.organization_id;
  return '{"status":"review"}';
 end if;
 select * into l from public.loans where id=s.loan_id and member_id=s.member_id and organization_id=s.organization_id for update;
 if not found or l.status not in ('disbursed','active') then return '{"status":"review"}'; end if;
 select * into c from public.loan_cases where loan_id=l.id and organization_id=l.organization_id for update;
 if not found or c.mandate is null then return '{"status":"manual"}'; end if;
 if c.mandate<>c.revision or c.consented_at is null or c.revoked_at is not null
  or c.proposal is not null or (c.consented_at at time zone 'Africa/Lagos')::date>=today
  or not exists(select from public.loan_events e where e.loan_id=l.id and e.organization_id=l.organization_id and e.action='enable'
   and e.actor_kind='member' and e.actor_id=l.member_id and e.details->>'mandate'=c.mandate::text and e.details->'schedule'=c.schedule)
 then
   update public.loan_cases set review_reason='Check member authorisation before collection',mandate=null,revoked_at=now(),revision=gen_random_uuid() where loan_id=l.id;
   return '{"status":"review"}';
 end if;
 perform 1 from public.loan_repayment_schedules where loan_id=l.id order by installment_number for update;
 select * into s from public.loan_repayment_schedules where id=p_instalment and loan_id=l.id and due_date=today and amount_paid<total_amount;
 if not found then return '{"status":"skipped"}'; end if;
 if not coalesce(public.loan_schedule_verified(l.id),false) or public.active_wallet_mode(l.organization_id)<>'live'
  or not exists(select from public.organizations where id=l.organization_id and status in ('active','approved') and subscription_status in ('active','trial') and subscription_end_date>now())
  or exists(select from public.loan_repayment_schedules where loan_id=l.id and due_date<today and amount_paid<total_amount)
 then
  update public.loan_cases set review_reason='Verify schedule, account status and missed payments',mandate=null,revoked_at=now(),revision=gen_random_uuid() where loan_id=l.id;
  return '{"status":"review"}';
 end if;
 due:=s.total_amount-s.amount_paid;
 insert into public.loan_collection_attempts(instalment_id,loan_id,organization_id,mandate,scheduled_for,amount,result)
  values(s.id,l.id,l.organization_id,c.mandate,today,due,'processing') on conflict do nothing returning request_id into k;
 if k is null then return '{"status":"skipped"}'; end if;
 begin
  receipt:=public.repay_member_loan(l.member_id,l.organization_id,l.id,due,k);
  if receipt->>'success' is distinct from 'true' or receipt ? 'replayed' then raise exception 'Unconfirmed collection'; end if;
  outcome:='paid';
 exception when others then
  outcome:=case when sqlerrm='Insufficient wallet balance' then 'insufficient' else 'review' end;
  update public.loan_cases set review_reason=case when outcome='insufficient' then 'Insufficient member balance' else 'Check failed collection' end,
    mandate=null,revoked_at=now(),revision=gen_random_uuid() where loan_id=l.id;
 end;
 update public.loan_collection_attempts set result=outcome where request_id=k;
 return jsonb_build_object('status',outcome,'member',l.member_id,'org',l.organization_id,'amount',due,'reference',k);
end $$;

create function public.loan_due_today(p_after uuid) returns table(instalment uuid) language sql stable security invoker set search_path='' as $$
 select s.id from public.loan_repayment_schedules s join public.loan_cases c on c.loan_id=s.loan_id
 where s.due_date=(now() at time zone 'Africa/Lagos')::date and s.amount_paid<s.total_amount and c.mandate is not null
 and (p_after is null or s.id>p_after) and not exists(select from public.loan_collection_attempts a where a.instalment_id=s.id)
 order by s.id limit 100
$$;

-- Scope reads in SQL too. Guarantors only receive the commitment and borrower label.
create function public.loan_guarantee_inbox(p_org uuid,p_member uuid) returns jsonb language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'borrower',m.full_name,'product',t.name,'principal',l.loan_amount,'total',l.total_amount,
  'months',l.duration_months,'status',l.status,'response',g.approval_status,'balance',l.balance) order by l.created_at desc),'[]'::jsonb)
 from public.loan_guarantor_approvals g join public.loans l on l.id=g.loan_id and l.organization_id=g.organization_id
 join public.members m on m.id=l.member_id and m.organization_id=l.organization_id
 left join public.loan_types t on t.id=l.loan_type_id and t.organization_id=l.organization_id
 where g.organization_id=p_org and g.guarantor_member_id=p_member and (l.status='pending' or g.approval_status='approved')
$$;

create function public.loan_portfolio(p_org uuid,p_member uuid,p_after uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 with items as (
 select l.id,l.status,l.loan_amount,l.total_amount,l.balance,l.amount_paid,l.interest_rate,l.duration_months,l.purpose,
 l.application_date,l.disbursement_date,l.next_payment_due_date,l.monthly_payment,l.rejection_reason,l.pricing_snapshot,
 m.full_name as borrower,m.member_id as number,t.name as product,c.revision,c.accepted_at,c.authorised_at,c.funded_at,c.assessed_at,
 c.guarantors,c.independent_review,c.proposal,c.mandate is not null as automatic,c.consented_at,c.grace_days,c.review_reason,
 case when p_member is null then c.eligibility end eligibility,case when p_member is null then l.monthly_income end income,
 case when p_member is null then l.employment_status end employment,case when p_member is null then c.assessment end assessment,
 case when l.status in ('disbursed','active','defaulted','completed') then coalesce(public.loan_schedule_verified(l.id),false) else c.loan_id is not null end verified,
 (select coalesce(jsonb_agg(jsonb_build_object('name',g.guarantor_name,'response',g.approval_status) order by g.guarantor_type),'[]'::jsonb)
  from public.loan_guarantor_approvals g where g.loan_id=l.id and g.organization_id=p_org) guarantees,
 (select coalesce(sum(s.total_amount-s.amount_paid),0) from public.loan_repayment_schedules s where s.loan_id=l.id and s.organization_id=p_org and s.member_id=l.member_id
  and s.due_date+coalesce(c.grace_days,0)<(now() at time zone 'Africa/Lagos')::date) overdue,
 (select coalesce(sum(s.total_amount-s.amount_paid),0) from public.loan_repayment_schedules s where s.loan_id=l.id and s.organization_id=p_org and s.member_id=l.member_id
  and s.due_date<=(now() at time zone 'Africa/Lagos')::date) due,
 exists(select from public.staff_loan_assessments a where a.loan_id=l.id and a.organization_id=p_org and a.recommendation='approve') staff_assessed
 from public.loans l join public.members m on m.id=l.member_id and m.organization_id=l.organization_id
 left join public.loan_cases c on c.loan_id=l.id and c.organization_id=l.organization_id and c.member_id=l.member_id
 left join public.loan_types t on t.id=l.loan_type_id and t.organization_id=l.organization_id
 where l.organization_id=p_org and (p_member is null or l.member_id=p_member) and (p_after is null or l.id>p_after) order by l.id limit 100
 ) select coalesce(jsonb_agg(to_jsonb(items) - 'pricing_snapshot' || jsonb_build_object('pricing',pricing_snapshot-'instalments'-'guarantorNumbers') order by id),'[]'::jsonb) from items
$$;

create function public.loan_statement(p_org uuid,p_member uuid,p_loan uuid) returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('revision',c.revision,'verified',coalesce(public.loan_schedule_verified(l.id),false),
 'offer',c.terms->'instalments',
 'schedule',coalesce((select jsonb_agg(jsonb_build_object('number',s.installment_number,'date',s.due_date,'principal',s.principal_amount,'interest',s.interest_amount,'fee',s.fee_amount,'amount',s.total_amount,'paid',s.amount_paid) order by s.installment_number)
 from public.loan_repayment_schedules s where s.loan_id=l.id and s.organization_id=p_org and s.member_id=l.member_id),'[]'::jsonb),
 'payments',coalesce((select jsonb_agg(jsonb_build_object('date',r.payment_date,'reference',r.reference_number,'amount',r.amount,'method',r.payment_method) order by r.payment_date desc)
 from public.repayments r where r.loan_id=l.id and r.organization_id=p_org),'[]'::jsonb),
 'events',case when p_member is null then coalesce((select jsonb_agg(x order by x.at desc) from
 (select e.action,e.created_at as at,e.details->>'note' as note,e.actor_kind as actor from public.loan_events e where e.loan_id=l.id and e.organization_id=p_org
 union all select h.new_status,h.created_at,h.notes,h.changed_by_name from public.loan_status_history h where h.loan_id=l.id and h.organization_id=p_org
 union all select a.recommendation,a.created_at,a.notes,a.staff_name from public.staff_loan_assessments a where a.loan_id=l.id and a.organization_id=p_org) x),'[]'::jsonb) else '[]'::jsonb end)
 from public.loans l left join public.loan_cases c on c.loan_id=l.id and c.organization_id=p_org and c.member_id=l.member_id
 where l.organization_id=p_org and l.id=p_loan and (p_member is null or l.member_id=p_member)
$$;
revoke all on function public.loan_qualification from public,anon,authenticated;
grant execute on function public.loan_qualification to service_role;
revoke all on function public.start_loan_case from public,anon,authenticated;
grant execute on function public.start_loan_case to service_role;
revoke all on function public.guarantees_ready from public,anon,authenticated;
grant execute on function public.guarantees_ready to service_role;
revoke all on function public.check_loan_decision from public,anon,authenticated;
grant execute on function public.check_loan_decision to service_role;
revoke all on function public.calculate_loan_overdue_days from public,anon,authenticated;
grant execute on function public.calculate_loan_overdue_days to service_role;
revoke all on function public.update_loan_next_payment_date from public,anon,authenticated;
grant execute on function public.update_loan_next_payment_date to service_role;
revoke all on function public.loan_schedule_copy from public,anon,authenticated;
grant execute on function public.loan_schedule_copy to service_role;
revoke all on function public.loan_schedule_verified from public,anon,authenticated;
grant execute on function public.loan_schedule_verified to service_role;
revoke all on function public.loan_case_action from public,anon,authenticated;
grant execute on function public.loan_case_action to service_role;
revoke all on function public.repay_member_loan from public,anon,authenticated;
grant execute on function public.repay_member_loan to service_role;
revoke all on function public.collect_loan_instalment from public,anon,authenticated;
grant execute on function public.collect_loan_instalment to service_role;
revoke all on function public.loan_due_today from public,anon,authenticated;
grant execute on function public.loan_due_today to service_role;
revoke all on function public.loan_guarantee_inbox from public,anon,authenticated;
grant execute on function public.loan_guarantee_inbox to service_role;
revoke all on function public.loan_portfolio from public,anon,authenticated;
grant execute on function public.loan_portfolio to service_role;
revoke all on function public.loan_statement from public,anon,authenticated;
grant execute on function public.loan_statement to service_role;
notify pgrst, 'reload schema';
