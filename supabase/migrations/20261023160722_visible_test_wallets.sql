create table public.test_wallet_entries (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id),
 member_id uuid references public.members(id),
 intent_id uuid not null,
 reference text not null unique,
 provider_id text not null unique,
 amount numeric(15,2) not null check(amount>0),
 provider_fee numeric(15,2) not null check(provider_fee>=0 and provider_fee<amount),
 created_at timestamptz not null default now()
);
create index test_wallet_owner on public.test_wallet_entries(organization_id,member_id,created_at desc);
alter table public.test_wallet_entries enable row level security;
revoke all on public.test_wallet_entries from public,anon,authenticated;
grant all on public.test_wallet_entries to service_role;
create function public.test_wallet_summary(p_org uuid,p_member uuid default null) returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('balance',coalesce((select sum(amount-provider_fee) from public.test_wallet_entries where organization_id=p_org and member_id is not distinct from p_member),0),'entries',coalesce((select jsonb_agg(to_jsonb(t)) from (select reference,amount,provider_fee,amount-provider_fee as credited_amount,created_at from public.test_wallet_entries where organization_id=p_org and member_id is not distinct from p_member order by created_at desc limit 10)t),'[]'::jsonb));
$$;
create function public.record_test_checkout(p_org uuid,p_intent uuid,p_member uuid,p_reference text,p_provider text,p_amount numeric,p_fee numeric) returns jsonb language plpgsql security invoker set search_path='' as $$
declare expected numeric; saved public.test_wallet_entries%rowtype; replay boolean:=false; summary jsonb;
begin
 if nullif(p_reference,'') is null or nullif(p_provider,'') is null or p_amount is null or p_fee is null or p_amount<=0 or p_fee<0 or p_fee>=p_amount or p_amount<>round(p_amount,2) or p_fee<>round(p_fee,2) then raise exception 'Invalid test payment'; end if;
 perform 1 from public.organizations where id=p_org for update;
 if not found then raise exception 'Unknown cooperative'; end if;
 if p_member is null then
 select amount into expected from public.cooperative_payment_intents where id=p_intent and organization_id=p_org and reference=p_reference;
 else
 select amount into expected from public.member_payment_intents where id=p_intent and organization_id=p_org and member_id=p_member and reference=p_reference;
 if not exists(select 1 from public.members where id=p_member and organization_id=p_org) then raise exception 'Member scope mismatch'; end if;
 end if;
 if expected is null or expected<>p_amount then raise exception 'Test payment intent mismatch'; end if;
 select * into saved from public.test_wallet_entries where reference=p_reference or provider_id=p_provider for update;
 if found then
 if saved.organization_id<>p_org or saved.member_id is distinct from p_member or saved.intent_id<>p_intent or saved.reference<>p_reference or saved.provider_id<>p_provider or saved.amount<>p_amount or saved.provider_fee<>p_fee then raise exception 'Test payment replay mismatch'; end if;
 replay:=true;
 else
 insert into public.test_wallet_entries(organization_id,member_id,intent_id,reference,provider_id,amount,provider_fee) values(p_org,p_member,p_intent,p_reference,p_provider,p_amount,p_fee);
 end if;
 summary:=public.test_wallet_summary(p_org,p_member);
 return jsonb_build_object('success',true,'test',true,'replayed',replay,'newTestBalance',summary->'balance','creditedAmount',p_amount-p_fee,'message','Test payment verified. Your test wallet has been credited.');
end $$;
revoke all on function public.test_wallet_summary(uuid,uuid),public.record_test_checkout(uuid,uuid,uuid,text,text,numeric,numeric) from public,anon,authenticated;
grant execute on function public.test_wallet_summary(uuid,uuid),public.record_test_checkout(uuid,uuid,uuid,text,text,numeric,numeric) to service_role;
