alter table public.withdrawal_requests add column if not exists release_destination text check(release_destination in ('wallet'));
alter table public.withdrawal_requests alter column bank_account_number drop not null,alter column bank_account_name drop not null,alter column bank_code drop not null;
alter table public.withdrawal_requests add constraint withdrawal_destination_details check(release_destination is not distinct from 'wallet' or (bank_account_number is not null and bank_account_name is not null and bank_code is not null));

-- Service-only, atomic member/cooperative savings movements. No historical balances are changed.
create function public.move_member_savings(p_member uuid,p_org uuid,p_plan uuid,p_amount numeric,p_action text,p_key uuid,p_request uuid default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare w public.member_wallets%rowtype; s public.savings_plans%rowtype; t public.transactions%rowtype; reserved numeric; new_wallet numeric; new_savings numeric; ref text;
begin
 if p_key is null or p_action not in ('deposit','withdraw') or p_amount is null or p_amount<=0 or p_amount::text in ('NaN','Infinity','-Infinity') or round(p_amount,2)<>p_amount then raise exception 'Enter a valid amount with at most two decimal places';end if;
 perform 1 from public.members where id=p_member and organization_id=p_org and status in ('active','approved') for update;
 if not found then raise exception 'Active member not found';end if;
 select * into w from public.member_wallets where member_id=p_member and organization_id=p_org for update;
 if not found or w.balance is null then raise exception 'Member wallet balance unavailable';end if;
 ref:='SAV-'||p_member::text||'-'||p_key::text;
 select * into t from public.transactions where organization_id=p_org and member_id=p_member and reference_number=ref;
 if found then
  if t.amount<>p_amount or t.metadata->>'savings_plan_id'<>p_plan::text or t.metadata->>'action'<>p_action then raise exception 'Request reference already used with different details';end if;
  return jsonb_build_object('success',true,'replayed',true,'newWalletBalance',w.balance);
 end if;
 select * into s from public.savings_plans where id=p_plan and member_id=p_member and organization_id=p_org for update;
 if not found then raise exception 'Savings plan not found';end if;
 if p_action='deposit' then
  if s.status<>'active' then raise exception 'Savings plan is not active';end if;
  if w.balance<p_amount then raise exception 'Insufficient wallet balance';end if;
  new_wallet:=w.balance-p_amount;new_savings:=coalesce(s.current_amount,0)+p_amount;
 else
  if p_request is not null and not exists(select 1 from public.withdrawal_requests where id=p_request and member_id=p_member and organization_id=p_org and savings_plan_id=p_plan and amount=p_amount and status='approved' and release_destination='wallet') then raise exception 'Approved savings request required';end if;
  if s.status not in ('active','completed') then raise exception 'Savings plan cannot be withdrawn';end if;
  if p_request is null and s.lock_until_target and coalesce(s.current_amount,0)<coalesce(s.target_amount,0) then raise exception 'Savings are locked until the target is reached';end if;
  if p_request is null and s.withdrawal_date>current_date then raise exception 'Savings are locked until the withdrawal date';end if;
  select coalesce(sum(amount),0) into reserved from public.withdrawal_requests where savings_plan_id=p_plan and member_id=p_member and organization_id=p_org and status in ('pending','approved') and (p_request is null or id<>p_request);
  if coalesce(s.current_amount,0)-reserved<p_amount then raise exception 'Insufficient unreserved savings balance';end if;
  new_wallet:=w.balance+p_amount;new_savings:=s.current_amount-p_amount;
 end if;
 update public.member_wallets set balance=new_wallet,updated_at=now() where id=w.id;
 update public.savings_plans set current_amount=new_savings,lock_until_target=case when p_action='withdraw' and s.current_amount>=s.target_amount then false else lock_until_target end,status=case when target_amount>0 and new_savings>=target_amount then 'completed' else 'active' end,updated_at=now() where id=s.id;
 insert into public.transactions(organization_id,member_id,wallet_id,transaction_type,amount,balance_before,balance_after,status,payment_method,reference_number,description,metadata)
 values(p_org,p_member,w.id,'transfer',p_amount,w.balance,new_wallet,'completed','wallet',ref,case when p_action='deposit' then 'Transfer to savings: ' else 'Release from savings: ' end||s.plan_name,jsonb_build_object('direction',case when p_action='deposit' then 'debit' else 'credit' end,'savings_plan_id',s.id,'action',p_action,'savings_action',case when p_action='deposit' then 'savings_deposit' else 'savings_withdrawal' end,'withdrawal_request_id',p_request));
 return jsonb_build_object('success',true,'newSavingsBalance',new_savings,'newWalletBalance',new_wallet,'targetReached',new_savings>=s.target_amount);
end $$;

create function public.contribute_member_program(p_member uuid,p_org uuid,p_enrollment uuid,p_program uuid,p_amount numeric,p_key uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare w public.member_wallets%rowtype; p public.savings_programs%rowtype; e public.member_program_enrollments%rowtype; t public.transactions%rowtype; c public.savings_contributions%rowtype; ref text;
begin
 if p_key is null or p_amount is null or p_amount<=0 or p_amount::text in ('NaN','Infinity','-Infinity') or round(p_amount,2)<>p_amount then raise exception 'Invalid contribution amount';end if;
 perform 1 from public.members where id=p_member and organization_id=p_org and status in ('active','approved') for update;
 if not found then raise exception 'Active member not found';end if;
 select * into w from public.member_wallets where member_id=p_member and organization_id=p_org for update;
 if not found or w.balance is null then raise exception 'Member wallet balance unavailable';end if;
 ref:='PROG-'||p_member::text||'-'||p_key::text;
 select * into t from public.transactions where member_id=p_member and organization_id=p_org and reference_number=ref;
 if found then
  if t.amount<>p_amount or t.metadata->>'enrollment_id'<>p_enrollment::text or t.metadata->>'program_id'<>p_program::text then raise exception 'Request reference already used with different details';end if;
  return jsonb_build_object('success',true,'replayed',true);
 end if;
 select * into p from public.savings_programs where id=p_program and organization_id=p_org for update;
 if not found or not p.is_active then raise exception 'Programme is not active';end if;
 select * into e from public.member_program_enrollments where id=p_enrollment and program_id=p_program and member_id=p_member and organization_id=p_org for update;
 if not found or e.enrollment_status<>'active' then raise exception 'Active enrolment not found';end if;
 if e.maturity_date<current_date then raise exception 'Programme enrolment has matured';end if;
 if p_amount<coalesce(p.minimum_contribution,0) or (p.maximum_contribution is not null and p_amount>p.maximum_contribution) then raise exception 'Contribution is outside programme limits';end if;
 if w.balance<p_amount then raise exception 'Insufficient wallet balance';end if;
 update public.member_wallets set balance=balance-p_amount,updated_at=now() where id=w.id;
 update public.member_program_enrollments set enrolled_amount=coalesce(enrolled_amount,0)+p_amount,total_contributed=coalesce(total_contributed,0)+p_amount,contribution_count=coalesce(contribution_count,0)+1,last_contribution_date=now(),updated_at=now() where id=e.id;
 update public.savings_programs set total_contributions_actual=coalesce(total_contributions_actual,0)+p_amount,updated_at=now() where id=p.id;
 insert into public.savings_contributions(enrollment_id,member_id,program_id,organization_id,amount,contribution_type,payment_method,status,transaction_reference) values(e.id,p_member,p.id,p_org,p_amount,'manual','wallet','completed',ref) returning * into c;
 insert into public.transactions(organization_id,member_id,wallet_id,transaction_type,amount,balance_before,balance_after,status,payment_method,reference_number,description,metadata) values(p_org,p_member,w.id,'contribution',p_amount,w.balance,w.balance-p_amount,'completed','wallet',ref,'Savings programme contribution',jsonb_build_object('direction','debit','enrollment_id',e.id,'program_id',p.id));
 return jsonb_build_object('success',true,'contribution',row_to_json(c));
end $$;

create function public.request_member_savings_release(p_member uuid,p_org uuid,p_plan uuid,p_amount numeric,p_reason text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare s public.savings_plans%rowtype; r public.withdrawal_requests%rowtype; reserved numeric;
begin
 if p_amount is null or p_amount<=0 or p_amount::text in ('NaN','Infinity','-Infinity') or round(p_amount,2)<>p_amount or length(trim(coalesce(p_reason,''))) not between 3 and 2000 then raise exception 'Enter a valid amount and reason';end if;
 perform 1 from public.members where id=p_member and organization_id=p_org and status in ('active','approved') for update;
 if not found then raise exception 'Active member not found';end if;
 select * into s from public.savings_plans where id=p_plan and member_id=p_member and organization_id=p_org for update;
 if not found or s.status not in ('active','completed') then raise exception 'Savings plan not available';end if;
 select coalesce(sum(amount),0) into reserved from public.withdrawal_requests where savings_plan_id=p_plan and organization_id=p_org and member_id=p_member and status in ('pending','approved');
 if s.current_amount-reserved<p_amount then raise exception 'Insufficient unreserved savings balance';end if;
 insert into public.withdrawal_requests(member_id,organization_id,savings_plan_id,amount,reason,status,release_destination) values(p_member,p_org,p_plan,p_amount,trim(p_reason),'pending','wallet') returning * into r;
 return jsonb_build_object('success',true,'request',row_to_json(r));
end $$;

create function public.review_member_savings_release(p_org uuid,p_request uuid,p_actor uuid,p_action text,p_reason text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare r public.withdrawal_requests%rowtype; outcome text; result jsonb;
begin
 if p_action not in ('approve','reject','disburse') then raise exception 'Invalid savings decision';end if;
 if not exists(select 1 from public.organization_admins where organization_id=p_org and user_id=p_actor and status='active') and not exists(select 1 from public.cooperative_users where organization_id=p_org and user_id=p_actor and role='admin' and status='active') then raise exception 'Cooperative administrator required';end if;
 select * into r from public.withdrawal_requests where id=p_request and organization_id=p_org;
 if not found then raise exception 'Savings request not found';end if;
 perform 1 from public.members where id=r.member_id and organization_id=p_org for update;
 perform 1 from public.member_wallets where member_id=r.member_id and organization_id=p_org for update;
 perform 1 from public.savings_plans where id=r.savings_plan_id and member_id=r.member_id and organization_id=p_org for update;
 select * into r from public.withdrawal_requests where id=p_request and organization_id=p_org for update;
 outcome:=case p_action when 'approve' then 'approved' when 'reject' then 'rejected' else 'completed' end;
 if r.status=outcome then return jsonb_build_object('success',true,'replayed',true);end if;
 if p_action in ('approve','reject') and r.status<>'pending' then raise exception 'Only pending requests can be reviewed';end if;
 if p_action='reject' and length(trim(coalesce(p_reason,'')))<3 then raise exception 'A rejection reason is required';end if;
 if p_action='disburse' then
  if r.release_destination is distinct from 'wallet' then raise exception 'Legacy payout request requires reconciliation; no wallet credit was made';end if;
  if r.status<>'approved' then raise exception 'Approve this request before releasing savings';end if;
  result:=public.move_member_savings(r.member_id,p_org,r.savings_plan_id,r.amount,'withdraw',r.id,r.id);
 end if;
 update public.withdrawal_requests set status=outcome,processed_by=p_actor,processed_at=now(),updated_at=now(),rejection_reason=case when p_action='reject' then trim(p_reason) else rejection_reason end where id=r.id;
 return jsonb_build_object('success',true,'message',case when p_action='disburse' then 'Savings released to the member wallet. No bank payout was made.' else 'Savings request '||outcome end);
end $$;
revoke all on function public.move_member_savings(uuid,uuid,uuid,numeric,text,uuid,uuid),public.contribute_member_program(uuid,uuid,uuid,uuid,numeric,uuid),public.request_member_savings_release(uuid,uuid,uuid,numeric,text),public.review_member_savings_release(uuid,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.move_member_savings(uuid,uuid,uuid,numeric,text,uuid,uuid),public.contribute_member_program(uuid,uuid,uuid,uuid,numeric,uuid),public.request_member_savings_release(uuid,uuid,uuid,numeric,text),public.review_member_savings_release(uuid,uuid,uuid,text,text) to service_role;

create or replace function public.enroll_cooperative_program(p_member uuid,p_org uuid,p_program uuid,p_amount numeric,p_target numeric)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare p public.savings_programs%rowtype; w public.member_wallets%rowtype; e public.member_program_enrollments%rowtype; active_count integer;
begin
 if p_target is not null and (p_target<0 or p_target::text in ('NaN','Infinity','-Infinity')) then raise exception 'Invalid savings target';end if;
 if p_amount is null or p_amount<0 or p_amount::text in ('NaN','Infinity','-Infinity') or round(p_amount,2)<>p_amount then raise exception 'Invalid initial contribution';end if;
 perform 1 from public.members where id=p_member and organization_id=p_org and status in ('active','approved') for update;
 if not found then raise exception 'Active member not found';end if;
 select * into w from public.member_wallets where member_id=p_member and organization_id=p_org for update;
 select * into p from public.savings_programs where id=p_program and organization_id=p_org for update;
 if not found then raise exception 'Programme not found';end if;
 select * into e from public.member_program_enrollments where member_id=p_member and program_id=p_program and organization_id=p_org;
 if found then return jsonb_build_object('success',true,'enrollment',row_to_json(e),'replayed',true);end if;
 if not p.is_active or not p.enrollment_open or p.enrollment_start_date>now() or p.enrollment_end_date<now() then raise exception 'Programme is not open for enrolment';end if;
 select count(*) into active_count from public.member_program_enrollments where program_id=p_program and enrollment_status='active';
 if p.max_participants is not null and active_count>=p.max_participants then raise exception 'Programme is full';end if;
 if p_amount>0 and (p_amount<p.minimum_contribution or (p.maximum_contribution is not null and p_amount>p.maximum_contribution)) then raise exception 'Contribution is outside programme limits';end if;
 if p_amount>0 and (w.id is null or w.balance<p_amount) then raise exception 'Insufficient member wallet balance';end if;
 insert into public.member_program_enrollments(program_id,member_id,organization_id,enrolled_amount,total_contributed,target_amount,contribution_count,enrollment_status,maturity_date)
 values(p_program,p_member,p_org,p_amount,p_amount,p_target,case when p_amount>0 then 1 else 0 end,'active',p.maturity_date) returning * into e;
 if p_amount>0 then
 update public.member_wallets set balance=balance-p_amount,updated_at=now() where id=w.id;
 insert into public.savings_contributions(enrollment_id,member_id,program_id,organization_id,amount,contribution_type,payment_method,status) values(e.id,p_member,p_program,p_org,p_amount,'manual','wallet','completed');
 insert into public.transactions(organization_id,member_id,wallet_id,transaction_type,amount,balance_before,balance_after,status,payment_method,reference_number,description,metadata) values(p_org,p_member,w.id,'contribution',p_amount,w.balance,w.balance-p_amount,'completed','wallet','ENROL-'||e.id::text,'Initial programme contribution',jsonb_build_object('direction','debit','enrollment_id',e.id));
 end if;
 update public.savings_programs set current_participants=active_count+1,total_contributions_actual=coalesce(total_contributions_actual,0)+p_amount,updated_at=now() where id=p_program;
 return jsonb_build_object('success',true,'enrollment',row_to_json(e));
end $$;

create unique index if not exists member_one_pending_loan on public.loans(organization_id,member_id) where status='pending';
create unique index if not exists member_one_pending_service_application on public.service_applications(organization_id,member_id,service_id) where status='pending';

-- Deploy only the service-only repayment primitive, without the separate legacy RLS rollout.
create table if not exists public.wallet_repayment_requests (
  request_id uuid primary key,
  member_id uuid not null references public.members(id),
  loan_id uuid not null references public.loans(id),
  amount numeric not null,
  result jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.wallet_repayment_requests enable row level security;
revoke all on public.wallet_repayment_requests from public, anon, authenticated;
grant all on public.wallet_repayment_requests to service_role;
create or replace function public.repay_member_loan(p_member_id uuid, p_organization_id uuid, p_loan_id uuid, p_amount numeric, p_request_id uuid)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare l public.loans%rowtype; w public.member_wallets%rowtype; c public.cooperative_wallets%rowtype;
  previous public.wallet_repayment_requests%rowtype; result jsonb; reference text;
begin
  if p_request_id is null then raise exception 'Request ID required';end if;
  if p_amount is null or p_amount <= 0 or p_amount::text in ('NaN','Infinity','-Infinity') or round(p_amount,2) <> p_amount then raise exception 'Invalid repayment amount'; end if;
  -- The member lock serializes retries across all their loans before checking idempotency.
  perform 1 from public.members where id=p_member_id and organization_id=p_organization_id and status in ('active','approved') for update;
  if not found then raise exception 'Member not active'; end if;
  select * into previous from public.wallet_repayment_requests where request_id = p_request_id;
  if found then
    if previous.member_id <> p_member_id or previous.loan_id <> p_loan_id or previous.amount <> p_amount then raise exception 'Request ID already used'; end if;
    return previous.result;
  end if;
  select * into l from public.loans where id=p_loan_id and member_id=p_member_id and organization_id=p_organization_id for update;
  if not found or l.status not in ('active','disbursed','defaulted') then raise exception 'Loan not available for repayment'; end if;
  if p_amount > l.balance then raise exception 'Repayment exceeds remaining loan balance'; end if;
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
    values(l.id,p_organization_id,p_amount,now(),'wallet',reference);
  insert into public.transactions(organization_id,member_id,loan_id,wallet_id,transaction_type,amount,balance_before,balance_after,status,payment_method,reference_number,description,metadata)
    values(p_organization_id,p_member_id,l.id,w.id,'loan_repayment',p_amount,w.balance,w.balance-p_amount,'completed','wallet',reference,'Loan repayment from member wallet',jsonb_build_object('direction','debit'));
  -- Cooperative wallets have a separate ledger entry without member_id to avoid double-counting member history.
  insert into public.transactions(organization_id,loan_id,wallet_id,transaction_type,amount,balance_before,balance_after,status,payment_method,reference_number,description,metadata)
    values(p_organization_id,l.id,c.id,'loan_repayment',p_amount,c.balance,coalesce(c.balance,0)+p_amount,'completed','wallet',reference || '-COOP','Loan repayment received',jsonb_build_object('direction','credit'));
  result := jsonb_build_object('success',true,'newBalance',w.balance-p_amount,'remainingLoanBalance',l.balance-p_amount,'isFullyPaid',l.balance=p_amount,'reference',reference);
  insert into public.wallet_repayment_requests(request_id,member_id,loan_id,amount,result) values(p_request_id,p_member_id,p_loan_id,p_amount,result);
  return result;
end $$;
revoke all on function public.repay_member_loan(uuid,uuid,uuid,numeric,uuid) from public, anon, authenticated;
grant execute on function public.repay_member_loan(uuid,uuid,uuid,numeric,uuid) to service_role;

create or replace function public.cooperative_wallet_operation(p_id uuid,p_org uuid,p_actor uuid,p_kind text,p_amount numeric,p_member uuid,p_reference text,p_note text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare cw public.cooperative_wallets%rowtype; mw public.member_wallets%rowtype; prior public.cooperative_wallet_operations%rowtype; response jsonb; op_status text;
begin
 if p_kind not in ('deposit','transfer','payout') or p_amount is null or p_amount<=0 or round(p_amount,2)<>p_amount or p_amount::text in ('NaN','Infinity','-Infinity') then raise exception 'Invalid wallet operation';end if;
 -- Consistent locking: member -> member wallet -> cooperative wallet.
 if p_kind='transfer' then
 perform 1 from public.members where id=p_member and organization_id=p_org and status in ('active','approved') for update;
 if not found then raise exception 'Active member not found';end if;
 insert into public.member_wallets(member_id,organization_id,balance) values(p_member,p_org,0) on conflict(member_id,organization_id) do nothing;
 select * into mw from public.member_wallets where member_id=p_member and organization_id=p_org for update;
 end if;
 insert into public.cooperative_wallets(organization_id,balance) values(p_org,0) on conflict(organization_id) do nothing;
 select * into cw from public.cooperative_wallets where organization_id=p_org for update;
 select * into prior from public.cooperative_wallet_operations where id=p_id or reference=p_reference;
 if found then
 if prior.organization_id<>p_org or prior.actor_id<>p_actor or prior.kind<>p_kind or prior.amount<>p_amount or prior.member_id is distinct from p_member then raise exception 'Request already used';end if;
 return prior.result||jsonb_build_object('status',prior.status,'replayed',true);
 end if;
 if p_kind<>'deposit' and cw.balance<p_amount then raise exception 'Insufficient cooperative funds';end if;
 op_status:=case when p_kind='payout' then 'pending' else 'completed' end;
 update public.cooperative_wallets set balance=balance+case when p_kind='deposit' then p_amount else -p_amount end,
 total_deposits=coalesce(total_deposits,0)+case when p_kind='deposit' then p_amount else 0 end,updated_at=now() where id=cw.id;
 insert into public.transactions(organization_id,wallet_id,member_id,transaction_type,amount,balance_before,balance_after,status,payment_method,reference_number,description,metadata)
 values(p_org,cw.id,p_member,case when p_kind='deposit' then 'deposit' when p_kind='payout' then 'withdrawal' else 'transfer' end,p_amount,cw.balance,cw.balance+case when p_kind='deposit' then p_amount else -p_amount end,op_status,case when p_kind='transfer' then 'internal' else 'paystack' end,p_reference,left(p_note,500),jsonb_build_object('wallet_operation',p_id,'direction',case when p_kind='deposit' then 'credit' else 'debit' end,'owner','cooperative'));
 if p_kind='transfer' then
 update public.member_wallets set balance=balance+p_amount,updated_at=now() where id=mw.id;
 insert into public.transactions(organization_id,wallet_id,member_id,transaction_type,amount,balance_before,balance_after,status,payment_method,reference_number,description,metadata)
 values(p_org,mw.id,p_member,'transfer',p_amount,mw.balance,mw.balance+p_amount,'completed','internal',p_reference,left(p_note,500),jsonb_build_object('wallet_operation',p_id,'direction','credit','owner','member'));
 insert into public.notifications(organization_id,member_id,title,message,notification_type) values(p_org,p_member,'Wallet credit','Your cooperative credited your wallet with NGN '||p_amount::text,'info');
 end if;
 response:=jsonb_build_object('success',true,'id',p_id,'reference',p_reference,'status',op_status,'newBalance',cw.balance+case when p_kind='deposit' then p_amount else -p_amount end);
 insert into public.cooperative_wallet_operations(id,organization_id,actor_id,kind,amount,member_id,reference,status,note,result) values(p_id,p_org,p_actor,p_kind,p_amount,p_member,p_reference,op_status,left(p_note,500),response);
 return response;
end $$;
