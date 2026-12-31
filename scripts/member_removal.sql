-- All checks and the selected action run in one transaction, with no cascading financial loss.
create or replace function public.remove_unused_member(p_org uuid, p_member uuid, p_owner uuid, p_archive boolean)
returns text language plpgsql security invoker set search_path='' as $$
declare
  m public.members%rowtype;
  w public.member_wallets%rowtype;
  dep record;
  linked boolean;
begin
  perform 1 from public.organization_admins
    where organization_id=p_org and user_id=p_owner and status='active' for share;
  if not found then return 'denied'; end if;
  select * into m from public.members where id=p_member and organization_id=p_org for update;
  if not found then return 'missing'; end if;
  select * into w from public.member_wallets where member_id=p_member and organization_id=p_org for update;
  if coalesce(w.balance,0)<>0 or m.virtual_account_number is not null or m.paystack_account_number is not null
    or exists(select from public.member_deposit_accounts where member_id=p_member and (customer_code is not null or lease_until>now()))
    or exists(select from public.loans where member_id=p_member and status in ('pending','approved','active','disbursed','defaulted'))
  then return 'open'; end if;

  if p_archive is true then
    if m.status<>'inactive' then
      update public.members set status='inactive', auth_version=coalesce(auth_version,0)+1, updated_at=now()
        where id=p_member and organization_id=p_org;
    end if;
    return 'archived';
  end if;
  if p_archive is null then return 'denied'; end if;
  if coalesce(w.total_deposits,0)<>0 or coalesce(w.total_withdrawals,0)<>0 or w.last_deposit_date is not null
    or m.paystack_customer_code is not null or m.user_id is not null
    or exists(select from public.member_wallets where member_id=p_member and organization_id<>p_org)
  then return 'history'; end if;
  if exists(select from public.member_payment_intents where member_id=p_member) then return 'checkout'; end if;
  -- Future links are protected by default, including tables with ON DELETE CASCADE.
  -- Only an empty wallet and disposable sign-in/directory records can be removed.
  for dep in
    select c.conrelid::regclass as rel, a.attname as col
    from pg_catalog.pg_constraint c
    join pg_catalog.pg_attribute a on a.attrelid=c.conrelid and a.attnum=c.conkey[1]
    where c.contype='f' and c.confrelid='public.members'::regclass
      and c.conrelid not in ('public.member_wallets'::regclass,'public.member_pins'::regclass,
        'public.auth_action_tokens'::regclass,'public.notifications'::regclass,'public.cooperative_branch_members'::regclass,
        'public.notification_email_deliveries'::regclass,'public.activity_sms_deliveries'::regclass)
  loop
    execute format('select exists (select from %s where %I=$1)',dep.rel,dep.col) into linked using p_member;
    if linked then return 'history'; end if;
  end loop;
  delete from public.members where id=p_member and organization_id=p_org;
  if not found then return 'missing'; end if;
  return 'deleted';
exception when foreign_key_violation then return 'history';
end $$;
revoke all on function public.remove_unused_member(uuid,uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.remove_unused_member(uuid,uuid,uuid,boolean) to service_role;
