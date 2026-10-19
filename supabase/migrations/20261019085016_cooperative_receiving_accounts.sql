-- Only verified provider data enters these tables. Shared-account receipts remain
-- unallocated and unavailable to spend until an administrator assigns ownership.
create table public.cooperative_receiving_accounts (
 id uuid primary key default gen_random_uuid(), organization_id uuid not null unique references public.organizations(id),
 key_fingerprint text not null unique, mode text not null check(mode in ('test','live')),
 customer_code text, customer_id text, provider_account_id text, account_number text, account_name text, bank_name text,
 status text not null default 'pending' check(status in ('pending','active')),
 lease_id uuid, lease_until timestamptz, created_at timestamptz not null default now(),
 unique(mode,provider_account_id), unique(mode,account_number)
);
create table public.paystack_bank_receipts (
 id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id),
 receiving_account_id uuid references public.cooperative_receiving_accounts(id),
 reference text not null, provider_id text not null, mode text not null check(mode in ('test','live')),
 amount numeric(15,2) not null check(amount>0), provider_fee numeric(15,2) not null default 0 check(provider_fee>=0),
 status text not null default 'unallocated' check(status in ('unallocated','member','operating')),
 member_id uuid references public.members(id), allocated_by uuid, allocation_note text, created_at timestamptz not null default now(), allocated_at timestamptz,
 unique(mode,reference),unique(mode,provider_id)
);
create index bank_receipts_org_created on public.paystack_bank_receipts(organization_id,created_at desc);
alter table public.cooperative_receiving_accounts enable row level security;
alter table public.paystack_bank_receipts enable row level security;
revoke all on public.cooperative_receiving_accounts,public.paystack_bank_receipts from public,anon,authenticated;
grant all on public.cooperative_receiving_accounts,public.paystack_bank_receipts to service_role;
create function public.claim_cooperative_receiving_account(p_org uuid,p_key text,p_mode text,p_lease uuid) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare a public.cooperative_receiving_accounts%rowtype;
begin
 insert into public.cooperative_receiving_accounts(organization_id,key_fingerprint,mode) values(p_org,p_key,p_mode) on conflict(organization_id) do nothing;
 select * into a from public.cooperative_receiving_accounts where organization_id=p_org for update;
 if a.key_fingerprint<>p_key or a.mode<>p_mode then raise exception 'Payment integration changed; contact support';end if;
 if a.status='active' then return to_jsonb(a);end if;
 if a.lease_until>now() then raise exception 'Account generation is in progress. Try again shortly';end if;
 update public.cooperative_receiving_accounts set lease_id=p_lease,lease_until=now()+interval '3 minutes' where id=a.id returning * into a;
 return to_jsonb(a);
end $$;
create function public.allocate_paystack_receipt(p_id uuid,p_org uuid,p_member uuid,p_actor uuid,p_note text) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare r public.paystack_bank_receipts%rowtype; w public.member_wallets%rowtype; cw public.cooperative_wallets%rowtype; target text; credit numeric;
begin
 target:=case when p_member is null then 'operating' else 'member' end;
 -- Same member -> wallet locking order as the other wallet operations.
 if p_member is not null then
  perform 1 from public.members where id=p_member and organization_id=p_org and status='active' for update;
  if not found then raise exception 'Active member not found';end if;
  insert into public.member_wallets(member_id,organization_id,balance) values(p_member,p_org,0) on conflict(member_id,organization_id) do nothing;
  select * into w from public.member_wallets where member_id=p_member and organization_id=p_org for update;
 else
  insert into public.cooperative_wallets(organization_id,balance) values(p_org,0) on conflict(organization_id) do nothing;
  select * into cw from public.cooperative_wallets where organization_id=p_org for update;
 end if;
 select * into r from public.paystack_bank_receipts where id=p_id and organization_id=p_org for update;
 if not found then raise exception 'Receipt not found';end if;
 if r.mode<>'live' then raise exception 'Test receipts cannot credit real wallet balances';end if;
 credit:=r.amount-r.provider_fee;
 if r.status<>'unallocated' then
  if r.status<>target or r.member_id is distinct from p_member then raise exception 'Receipt already allocated';end if;
  return jsonb_build_object('success',true,'replayed',true);
 end if;
 if p_member is not null then
  update public.member_wallets set balance=balance+credit,total_deposits=coalesce(total_deposits,0)+credit,updated_at=now() where id=w.id;
 else
  update public.cooperative_wallets set balance=balance+credit,total_deposits=coalesce(total_deposits,0)+credit,updated_at=now() where id=cw.id;
 end if;
 insert into public.transactions(organization_id,member_id,wallet_id,transaction_type,amount,balance_before,balance_after,status,payment_method,reference_number,description,metadata)
 values(p_org,p_member,case when p_member is null then cw.id else w.id end,'deposit',credit,case when p_member is null then cw.balance else w.balance end,(case when p_member is null then cw.balance else w.balance end)+credit,'completed','paystack',r.reference,'Verified bank transfer',jsonb_build_object('bank_receipt',r.id,'owner',case when p_member is null then 'cooperative' else 'member' end,'direction','credit','provider_fee',r.provider_fee));
 update public.paystack_bank_receipts set status=target,member_id=p_member,allocated_by=p_actor,allocation_note=left(p_note,500),allocated_at=now() where id=r.id;
 if p_member is not null then insert into public.notifications(organization_id,member_id,title,message,notification_type) values(p_org,p_member,'Bank transfer received','NGN '||credit::text||' has been credited to your wallet.','success');end if;
 return jsonb_build_object('success',true,'replayed',false);
end $$;
create function public.record_paystack_receipt(p_org uuid,p_account uuid,p_reference text,p_provider text,p_mode text,p_amount numeric,p_fee numeric,p_member uuid default null) returns uuid
language plpgsql security invoker set search_path='' as $$
declare r public.paystack_bank_receipts%rowtype; receipt_id uuid;
begin
 if p_amount is null or p_amount<=0 or p_amount::text in ('NaN','Infinity','-Infinity') or round(p_amount,2)<>p_amount or p_fee is null or p_fee<0 or p_fee>=p_amount or p_fee::text in ('NaN','Infinity','-Infinity') then raise exception 'Invalid receipt amount';end if;
 if p_account is not null and not exists(select 1 from public.cooperative_receiving_accounts where id=p_account and organization_id=p_org and mode=p_mode and status='active') then raise exception 'Receiving account not found';end if;
 if p_account is null and p_member is null then raise exception 'A verified account owner is required';end if;
 insert into public.paystack_bank_receipts(organization_id,receiving_account_id,reference,provider_id,mode,amount,provider_fee)
 values(p_org,p_account,p_reference,p_provider,p_mode,p_amount,p_fee) on conflict do nothing returning id into receipt_id;
 select * into r from public.paystack_bank_receipts where mode=p_mode and (reference=p_reference or provider_id=p_provider) for update;
 if not found or r.organization_id<>p_org or r.reference<>p_reference or r.provider_id<>p_provider or r.receiving_account_id is distinct from p_account or r.amount<>p_amount or r.provider_fee<>p_fee then raise exception 'Receipt identity mismatch';end if;
 if receipt_id is not null and exists(select 1 from public.transactions where organization_id=p_org and reference_number=p_reference and status='completed') then raise exception 'Historical payment requires reconciliation';end if;
 if p_member is not null and p_mode='live' and r.status='unallocated' then perform public.allocate_paystack_receipt(r.id,p_org,p_member,null,'Verified member dedicated virtual account');end if;
 return r.id;
end $$;
revoke all on function public.claim_cooperative_receiving_account(uuid,text,text,uuid),public.allocate_paystack_receipt(uuid,uuid,uuid,uuid,text),public.record_paystack_receipt(uuid,uuid,text,text,text,numeric,numeric,uuid) from public,anon,authenticated;
grant execute on function public.claim_cooperative_receiving_account(uuid,text,text,uuid),public.allocate_paystack_receipt(uuid,uuid,uuid,uuid,text),public.record_paystack_receipt(uuid,uuid,text,text,text,numeric,numeric,uuid) to service_role;

create table public.member_payment_intents (
 id uuid primary key, organization_id uuid not null references public.organizations(id), member_id uuid not null references public.members(id),
 amount numeric(15,2) not null check(amount>0), reference text not null unique, created_at timestamptz not null default now()
);
alter table public.member_payment_intents enable row level security;
revoke all on public.member_payment_intents from public,anon,authenticated;
grant all on public.member_payment_intents to service_role;
create index member_payment_intents_member_idx on public.member_payment_intents(member_id,organization_id,created_at desc);
