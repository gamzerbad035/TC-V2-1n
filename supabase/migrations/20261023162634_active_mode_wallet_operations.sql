create table public.test_wallet_operations (
 id uuid primary key, organization_id uuid not null references public.organizations(id),actor_id uuid not null,
 kind text not null check(kind in ('transfer','payout')), amount numeric(15,2) not null check(amount>0),member_id uuid references public.members(id),
 reference text not null unique,status text not null check(status in ('pending','completed','failed')), note text,created_at timestamptz not null default now()
);
create index test_operations_owner on public.test_wallet_operations(organization_id,member_id,created_at desc);
alter table public.test_wallet_operations enable row level security;
revoke all on public.test_wallet_operations from public,anon,authenticated;
grant all on public.test_wallet_operations to service_role;
create or replace function public.test_wallet_summary(p_org uuid,p_member uuid default null) returns jsonb language sql stable security invoker set search_path='' as $$
 with credits as (select coalesce(sum(amount-provider_fee),0) as total from public.test_wallet_entries where organization_id=p_org and member_id is not distinct from p_member),
 movements as(select coalesce(sum(case when p_member is null and status in ('pending','completed') then -amount when p_member is not null and member_id=p_member and kind='transfer' and status='completed' then amount else 0 end),0) as delta,coalesce(sum(case when p_member is null and kind='payout' and status='completed' then amount else 0 end),0) as withdrawn from public.test_wallet_operations where organization_id=p_org),
 history as(select id,reference,amount-provider_fee as amount,'deposit'::text as transaction_type,'completed'::text as status,'credit'::text as direction,created_at from public.test_wallet_entries where organization_id=p_org and member_id is not distinct from p_member union all select id,reference,amount,case when kind='payout' then 'withdrawal' else 'transfer' end,status,case when p_member is null then 'debit' else 'credit' end,created_at from public.test_wallet_operations where organization_id=p_org and (p_member is null or (member_id=p_member and kind='transfer')))
 select jsonb_build_object('balance',credits.total+movements.delta,'total_deposits',credits.total,'total_withdrawals',movements.withdrawn,'pending_payouts',(select coalesce(sum(amount),0) from public.test_wallet_operations where organization_id=p_org and kind='payout' and status='pending'),'member_wallet_funds',(select coalesce(sum(amount-provider_fee),0) from public.test_wallet_entries where organization_id=p_org and member_id is not null)+(select coalesce(sum(amount),0) from public.test_wallet_operations where organization_id=p_org and kind='transfer' and status='completed'),'transactions',coalesce((select jsonb_agg(to_jsonb(h)) from (select * from history order by created_at desc limit 20)h),'[]'::jsonb),'entries',coalesce((select jsonb_agg(to_jsonb(t)) from (select reference,amount,provider_fee,amount-provider_fee as credited_amount,created_at from public.test_wallet_entries where organization_id=p_org and member_id is not distinct from p_member order by created_at desc limit 10)t),'[]'::jsonb)) from credits,movements;
$$;
create function public.test_cooperative_operation(p_id uuid,p_org uuid,p_actor uuid,p_kind text,p_amount numeric,p_member uuid,p_reference text,p_note text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare prior public.test_wallet_operations%rowtype; available numeric; outcome text;
begin
 if p_kind not in ('transfer','payout') or p_amount is null or p_amount<=0 or p_amount<>round(p_amount,2) or p_amount::text in ('NaN','Infinity','-Infinity') then raise exception 'Invalid wallet operation';end if;
 perform 1 from public.organizations where id=p_org for update;if not found then raise exception 'Cooperative not found';end if;
 select * into prior from public.test_wallet_operations where id=p_id or reference=p_reference;
 if found then
 if prior.organization_id<>p_org or prior.actor_id<>p_actor or prior.kind<>p_kind or prior.amount<>p_amount or prior.member_id is distinct from p_member or prior.reference<>p_reference then raise exception 'Request already used';end if;
 return jsonb_build_object('success',true,'id',prior.id,'reference',prior.reference,'status',prior.status,'replayed',true);end if;
 if p_kind='transfer' and not exists(select 1 from public.members where id=p_member and organization_id=p_org and status='active') then raise exception 'Active member not found';end if;
 if p_kind='payout' and p_member is not null then raise exception 'Invalid payout member';end if;
 available:=(public.test_wallet_summary(p_org,null)->>'balance')::numeric;
 if available<p_amount then raise exception 'Insufficient cooperative funds';end if;
 outcome:=case when p_kind='payout' then 'pending' else 'completed' end;
 insert into public.test_wallet_operations(id,organization_id,actor_id,kind,amount,member_id,reference,status,note)values(p_id,p_org,p_actor,p_kind,p_amount,p_member,p_reference,outcome,left(p_note,500));
 return jsonb_build_object('success',true,'id',p_id,'reference',p_reference,'status',outcome,'newBalance',available-p_amount);
end $$;
create function public.settle_test_cooperative_payout(p_id uuid,p_org uuid,p_status text) returns boolean language plpgsql security invoker set search_path='' as $$
declare prior public.test_wallet_operations%rowtype;
begin
 if p_status not in ('completed','failed') then raise exception 'Invalid payout outcome';end if;
 perform 1 from public.organizations where id=p_org for update;
 select * into prior from public.test_wallet_operations where id=p_id and organization_id=p_org and kind='payout' for update;
 if not found then raise exception 'Payout not found';end if;
 if prior.status<>'pending' then return prior.status=p_status;end if;
 update public.test_wallet_operations set status=p_status where id=p_id;return true;
end $$;
revoke all on function public.test_cooperative_operation(uuid,uuid,uuid,text,numeric,uuid,text,text),public.settle_test_cooperative_payout(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.test_cooperative_operation(uuid,uuid,uuid,text,numeric,uuid,text,text),public.settle_test_cooperative_payout(uuid,uuid,text) to service_role;
