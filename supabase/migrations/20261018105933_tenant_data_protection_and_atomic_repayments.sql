-- Coordinate this migration with the application release. It removes public table access.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;
create or replace function private.is_platform_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) is not null and exists (select 1 from auth.users u where u.id = (select auth.uid()) and u.email_confirmed_at is not null) and exists (
    select 1 from public.super_admins s where s.user_id = (select auth.uid()) and s.status = 'active'
  ) and (select auth.jwt()->>'aal') = 'aal2';
$$;
create or replace function private.can_manage_organization(organization_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) is not null and exists (select 1 from auth.users u where u.id = (select auth.uid()) and u.email_confirmed_at is not null) and (
    exists (select 1 from public.organization_admins a where a.organization_id = $1 and a.user_id = (select auth.uid()) and a.status = 'active')
    or exists (select 1 from public.cooperative_users u where u.organization_id = $1 and u.user_id = (select auth.uid()) and u.status = 'active' and u.role = 'admin')
  );
$$;
revoke all on function private.is_platform_admin() from public, anon;
revoke all on function private.can_manage_organization(uuid) from public, anon;
grant execute on function private.is_platform_admin(), private.can_manage_organization(uuid) to authenticated;
do $$
declare t record; p record; predicate text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
    execute format('revoke all on public.%I from anon', t.tablename);
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = t.tablename loop
      execute format('drop policy %I on public.%I', p.policyname, t.tablename);
    end loop;
    -- Authentication internals and archives are server-only.
    if t.tablename in ('auth_action_tokens', 'auth_rate_limits', 'member_pins', 'deleted_organizations_archive', 'coopeasy_admins_archived', 'paystack_settings') then
      execute format('revoke all on public.%I from authenticated', t.tablename);
      continue;
    end if;
    predicate := 'private.is_platform_admin()';
    if t.tablename = 'organizations' then
      predicate := predicate || ' or private.can_manage_organization(id)';
    elsif exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = t.tablename and column_name = 'organization_id') then
      predicate := predicate || ' or private.can_manage_organization(organization_id)';
    end if;
    execute format('create policy tenant_select on public.%I for select to authenticated using (%s)', t.tablename, predicate);
    -- Read your own role without granting yourself an elevated role or another tenancy.
    if t.tablename in ('super_admins', 'organization_admins', 'cooperative_users') then
      execute format('create policy own_role_read on public.%I for select to authenticated using (user_id = (select auth.uid()))', t.tablename);
    end if;
    execute format('create policy tenant_insert on public.%I for insert to authenticated with check (%s)', t.tablename, predicate);
    execute format('create policy tenant_update on public.%I for update to authenticated using (%s) with check (%s)', t.tablename, predicate, predicate);
    execute format('create policy tenant_delete on public.%I for delete to authenticated using (%s)', t.tablename, predicate);
  end loop;
end $$;
-- Views otherwise run with their creator's privileges and bypass the above policies.
alter view if exists public.loan_summary_view set (security_invoker = true);
alter view if exists public.savings_program_analytics set (security_invoker = true);
-- Financial changes below are atomic and callable only by trusted server handlers.
create table if not exists public.wallet_repayment_requests (
  request_id uuid primary key,
  member_id uuid not null references public.members(id),
  loan_id uuid not null references public.loans(id),
  amount numeric not null,
  result jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.wallet_repayment_requests enable row level security;
revoke all on public.wallet_repayment_requests from anon, authenticated;
grant all on public.wallet_repayment_requests to service_role;
create or replace function public.repay_member_loan(p_member_id uuid, p_organization_id uuid, p_loan_id uuid, p_amount numeric, p_request_id uuid)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare l public.loans%rowtype; w public.member_wallets%rowtype; c public.cooperative_wallets%rowtype;
  previous public.wallet_repayment_requests%rowtype; result jsonb; reference text;
begin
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
  if not found or l.status not in ('active','disbursed') then raise exception 'Loan not available for repayment'; end if;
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
  insert into public.transactions(organization_id,member_id,loan_id,wallet_id,transaction_type,amount,balance_before,balance_after,status,payment_method,reference_number,description)
    values(p_organization_id,p_member_id,l.id,w.id,'loan_repayment',p_amount,w.balance,w.balance-p_amount,'completed','wallet',reference,'Loan repayment from member wallet');
  -- Cooperative wallets have a separate ledger entry without member_id to avoid double-counting member history.
  insert into public.transactions(organization_id,loan_id,wallet_id,transaction_type,amount,balance_before,balance_after,status,payment_method,reference_number,description)
    values(p_organization_id,l.id,c.id,'loan_repayment',p_amount,c.balance,coalesce(c.balance,0)+p_amount,'completed','wallet',reference || '-COOP','Loan repayment received');
  result := jsonb_build_object('success',true,'newBalance',w.balance-p_amount,'remainingLoanBalance',l.balance-p_amount,'isFullyPaid',l.balance=p_amount,'reference',reference);
  insert into public.wallet_repayment_requests(request_id,member_id,loan_id,amount,result) values(p_request_id,p_member_id,p_loan_id,p_amount,result);
  return result;
end $$;
revoke all on function public.repay_member_loan(uuid,uuid,uuid,numeric,uuid) from public, anon, authenticated;
grant execute on function public.repay_member_loan(uuid,uuid,uuid,numeric,uuid) to service_role;
