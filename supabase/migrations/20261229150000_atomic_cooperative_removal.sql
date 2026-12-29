-- Retain only reconciliation data. A delayed success must never grant a subscription.
create table public.retired_cooperative_checkouts (
  id uuid primary key,
  organization_id uuid not null,
  reference text not null unique,
  target_plan text not null,
  amount_kobo bigint not null,
  mode text not null,
  retired_at timestamptz not null default now(),
  provider_id text,
  paid_at timestamptz,
  review_required boolean not null default false
);
alter table public.retired_cooperative_checkouts enable row level security;
revoke all on public.retired_cooperative_checkouts from public, anon, authenticated;
grant select, insert, update on public.retired_cooperative_checkouts to service_role;

create function public.remove_unpaid_cooperative(
  p_org uuid, p_actor uuid, p_reason text, p_confirmed text[]
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  org public.organizations%rowtype;
  users jsonb;
begin
  if nullif(btrim(p_reason), '') is null or length(p_reason) > 500 or
     not exists (select 1 from public.super_admins where user_id=p_actor and status='active')
  then raise exception 'administrative_confirmation_required'; end if;

  select * into org from public.organizations where id=p_org for update;
  if not found then raise exception 'cooperative_missing'; end if;
  perform 1 from public.cooperative_subscription_invoices where organization_id=p_org order by id for update;
  if exists (
    select 1 from public.cooperative_subscription_invoices
    where organization_id=p_org and mode='live' and (
      paid_at is not null or provider_id is not null or result is not null
      or status not in ('draft','pending') or expires_at is null or expires_at > now()
      or ((authorization_url is not null or status='pending')
          and (reference = any(p_confirmed)) is not true)
    )
  ) then raise exception 'checkout_protected'; end if;

  perform 1 from public.cooperative_wallets where organization_id=p_org for update;
  perform 1 from public.member_wallets where organization_id=p_org for update;
  if exists (select 1 from public.cooperative_wallets where organization_id=p_org
             and (balance<>0 or total_deposits<>0 or total_withdrawals<>0
                  or total_loans_disbursed<>0 or total_repayments_received<>0))
     or exists (select 1 from public.member_wallets where organization_id=p_org
                and (balance<>0 or total_deposits<>0 or total_withdrawals<>0))
     or exists (select 1 from public.transactions where organization_id=p_org)
     or exists (select 1 from public.loans where organization_id=p_org)
     or exists (select 1 from public.repayments where organization_id=p_org)
     or exists (select 1 from public.contributions where organization_id=p_org)
     or exists (select 1 from public.savings_contributions where organization_id=p_org)
     or exists (select 1 from public.savings_program_transactions where organization_id=p_org)
     or exists (select 1 from public.withdrawal_requests where organization_id=p_org)
  then raise exception 'financial_history_protected'; end if;

  select coalesce(jsonb_agg(distinct user_id), '[]'::jsonb) into users from (
    select user_id from public.organization_admins where organization_id=p_org
    union all select user_id from public.members where organization_id=p_org
    union all select user_id from public.cooperative_users where organization_id=p_org
    -- Older partial removals could leave only a registration session and invoice.
    union all select s.user_id from public.cooperative_onboarding_sessions s
      join public.cooperative_subscription_invoices i
        on i.id=s.invoice_id and i.organization_id=s.organization_id and i.created_by=s.user_id
      where s.organization_id=p_org and i.purpose='registration' and org.status='pending'
  ) linked where user_id<>p_actor;

  insert into public.deleted_organizations_archive
    (organization_id,organization_name,cooperative_id,deleted_by,reason)
    values(p_org,org.name,org.cooperative_id,p_actor,btrim(p_reason));
  insert into public.retired_cooperative_checkouts
    (id,organization_id,reference,target_plan,amount_kobo,mode)
    select id,organization_id,reference,target_plan,amount_kobo,mode
    from public.cooperative_subscription_invoices where organization_id=p_org and mode='live';
  delete from public.cooperative_subscription_invoices where organization_id=p_org;
  -- Use the existing FK cascades. Any protected reference rolls back the entire call.
  delete from public.organizations where id=p_org;
  if not found then raise exception 'cooperative_missing'; end if;
  return jsonb_build_object('removed',true,'registrationType',org.registration_type,'users',users);
end;
$$;
revoke all on function public.remove_unpaid_cooperative(uuid,uuid,text,text[]) from public, anon, authenticated;
grant execute on function public.remove_unpaid_cooperative(uuid,uuid,text,text[]) to service_role;
