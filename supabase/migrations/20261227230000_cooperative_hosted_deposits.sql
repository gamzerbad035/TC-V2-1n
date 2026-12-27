-- Additional hosted collections never replace the cooperative's bank or payout settings.
create table public.collection_connections (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id),
 gateway text not null check (gateway in ('flutterwave','monnify','interswitch')),
 environment text not null check (environment in ('sandbox','live')),
 secret_id uuid not null unique,
 created_by uuid not null,
 created_at timestamptz not null default now(),
 enabled boolean not null default false,
 retired_at timestamptz,
 changed_by uuid not null,
 changed_at timestamptz not null default now(),
 unique (organization_id,id),
 check (not enabled or (environment='live' and retired_at is null))
);
create unique index collection_current on public.collection_connections(organization_id,gateway,environment) where retired_at is null;
create table public.collection_checkouts (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 connection_id uuid not null,
 member_id uuid,
 actor_id uuid not null,
 reference text unique not null check(reference ~ '^CV[A-F0-9]{32}$'),
 amount numeric(15,2) not null check(amount between 100 and 100000000),
 external_reference text,
 provider_id text,
 provider_fee numeric(15,2),
 created_at timestamptz not null default now(),
 verified_at timestamptz,
 last_check timestamptz,
 foreign key(organization_id,connection_id) references public.collection_connections(organization_id,id),
 check (member_id is null or member_id=actor_id),
 check (provider_fee is null or (provider_fee>=0 and provider_fee<amount))
);
create unique index collection_provider_once on public.collection_checkouts(provider_id) where provider_id is not null;
create index collection_by_org on public.collection_checkouts(organization_id,connection_id);
create index collection_by_actor on public.collection_checkouts(organization_id,actor_id,created_at desc);
alter table public.collection_connections enable row level security;
alter table public.collection_checkouts enable row level security;
revoke all on public.collection_connections,public.collection_checkouts from public,anon,authenticated;
grant select,insert,update on public.collection_connections,public.collection_checkouts to service_role;

-- Credentials are versioned. A pending checkout must always verify against its original merchant.
create function public.save_collection_connection(p_org uuid,p_actor uuid,p_gateway text,p_environment text,p_keys jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
declare new_id uuid; key_id uuid;
begin
 if not exists(select 1 from public.organization_admins where organization_id=p_org and user_id=p_actor and status='active') then raise exception 'Owner required'; end if;
 perform 1 from public.organizations where id=p_org for update;
 select vault.create_secret(p_keys::text) into key_id;
 update public.collection_connections set retired_at=now(),enabled=false,changed_by=p_actor,changed_at=now()
 where organization_id=p_org and gateway=p_gateway and environment=p_environment and retired_at is null;
 insert into public.collection_connections(organization_id,gateway,environment,secret_id,created_by,changed_by)
 values(p_org,p_gateway,p_environment,key_id,p_actor,p_actor) returning id into new_id;
 return new_id;
end $$;

create function public.collection_credentials(p_org uuid,p_connection uuid)
returns jsonb language sql security invoker stable set search_path='' as $$
 select v.decrypted_secret::jsonb from public.collection_connections c
 join vault.decrypted_secrets v on v.id=c.secret_id where c.organization_id=p_org and c.id=p_connection
$$;

-- The server verifies provider evidence before invoking this service-only settlement.
create function public.settle_collection(p_org uuid,p_reference text,p_connection uuid,p_provider_id text,p_amount numeric,p_fee numeric)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 checkout public.collection_checkouts%rowtype;
 merchant public.collection_connections%rowtype;
 credit numeric; prior numeric; wallet uuid; provider_key text;
begin
 select * into strict checkout from public.collection_checkouts
 where organization_id=p_org and reference=p_reference and connection_id=p_connection for update;
 select * into strict merchant from public.collection_connections where id=p_connection and organization_id=p_org;
 if p_provider_id is null or length(trim(p_provider_id)) not between 1 and 200 or
 p_amount is distinct from checkout.amount or p_fee is null or p_fee<0 or p_fee>=p_amount or round(p_fee,2)<>p_fee
 then raise exception 'Invalid verification'; end if;
 provider_key:=merchant.gateway||':'||merchant.environment||':'||p_provider_id;
 if checkout.verified_at is not null then
  if checkout.provider_id is distinct from provider_key or checkout.provider_fee is distinct from p_fee then raise exception 'Verification mismatch'; end if;
  return jsonb_build_object('replayed',true);
 end if;
 update public.collection_checkouts set verified_at=now(),provider_id=provider_key,provider_fee=p_fee where id=checkout.id;
 -- A sandbox checkout is an isolated connection test, never a ledger credit.
 if merchant.environment='sandbox' then return jsonb_build_object('sandbox',true); end if;
 if public.active_wallet_mode(p_org) is distinct from 'live' then raise exception 'Wallet mode changed'; end if;
 if exists(select 1 from public.transactions where organization_id=p_org and reference_number=p_reference) then raise exception 'Reconciliation required';end if;
 credit:=checkout.amount-p_fee;
 if checkout.member_id is null then
  insert into public.cooperative_wallets(organization_id,balance) values (p_org,0) on conflict(organization_id) do nothing;
  update public.cooperative_wallets set balance=balance+credit,total_deposits=coalesce(total_deposits,0)+credit,updated_at=now()
   where organization_id=p_org returning id,balance-credit into strict wallet,prior;
 else
  if not exists(select 1 from public.members where id=checkout.member_id and organization_id=p_org and status in ('active','approved')) then raise exception 'Member unavailable'; end if;
  insert into public.member_wallets(member_id,organization_id,balance) values (checkout.member_id,p_org,0) on conflict(member_id,organization_id) do nothing;
  update public.member_wallets set balance=balance+credit,total_deposits=coalesce(total_deposits,0)+credit,updated_at=now()
   where organization_id=p_org and member_id=checkout.member_id returning id,balance-credit into strict wallet,prior;
 end if;
 if prior is null then raise exception 'Balance unavailable'; end if;
 insert into public.transactions(organization_id,member_id,wallet_id,transaction_type,amount,balance_before,balance_after,status,payment_method,reference_number,description,metadata)
 values(p_org,checkout.member_id,wallet,'deposit',credit,prior,prior+credit,'completed',merchant.gateway,p_reference,'Verified '||merchant.gateway||' deposit',
 jsonb_build_object('direction','credit','owner',case when checkout.member_id is null then 'cooperative' else 'member' end,'provider_fee',p_fee,'checkout_id',checkout.id,'gross',checkout.amount));
 return jsonb_build_object('credited',credit);
end $$;
revoke all on function public.save_collection_connection(uuid,uuid,text,text,jsonb),public.collection_credentials(uuid,uuid),public.settle_collection(uuid,text,uuid,text,numeric,numeric) from public,anon,authenticated;
grant execute on function public.save_collection_connection(uuid,uuid,text,text,jsonb),public.collection_credentials(uuid,uuid),public.settle_collection(uuid,text,uuid,text,numeric,numeric) to service_role;
