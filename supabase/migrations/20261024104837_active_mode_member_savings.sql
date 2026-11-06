-- Keep test savings separate from live balances; do not copy or rewrite existing funds.
alter table public.withdrawal_requests add column financial_mode text not null default 'live' check(financial_mode in ('test','live'));
create table public.test_savings_movements (
 id uuid primary key, organization_id uuid not null references public.organizations(id), member_id uuid not null references public.members(id),
 savings_plan_id uuid not null references public.savings_plans(id), action text not null check(action in ('deposit','withdraw')),
 amount numeric(15,2) not null check(amount>0), wallet_before numeric(15,2) not null, wallet_after numeric(15,2) not null,
 savings_before numeric(15,2) not null, savings_after numeric(15,2) not null, withdrawal_request_id uuid references public.withdrawal_requests(id),created_at timestamptz not null default now()
);
create index test_savings_owner on public.test_savings_movements(organization_id,member_id,savings_plan_id,created_at desc);
create table public.member_savings_records (
 request_id uuid primary key, organization_id uuid not null references public.organizations(id), member_id uuid not null references public.members(id),
 savings_plan_id uuid not null references public.savings_plans(id),actor_id uuid not null,amount numeric(15,2) not null check(amount>0),
 financial_mode text not null check(financial_mode in ('test','live')),reason text not null,created_at timestamptz not null default now()
);
create index savings_records_org on public.member_savings_records(organization_id,created_at desc);
create index savings_records_member on public.member_savings_records(member_id);
create index savings_records_plan on public.member_savings_records(savings_plan_id);
alter table public.test_savings_movements enable row level security;
alter table public.member_savings_records enable row level security;
revoke all on public.test_savings_movements,public.member_savings_records from public,anon,authenticated;
grant all on public.test_savings_movements,public.member_savings_records to service_role;
alter function public.test_wallet_summary(uuid,uuid) rename to test_wallet_funding_summary;
create function public.test_wallet_summary(p_org uuid,p_member uuid default null) returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare b jsonb;delta numeric;held numeric;history jsonb;
begin
 b:=public.test_wallet_funding_summary(p_org,p_member);
 select coalesce(sum(case when action='deposit' then -amount else amount end),0) into delta from public.test_savings_movements where organization_id=p_org and member_id=p_member;
 select coalesce(sum(case when action='deposit' then amount else -amount end),0) into held from public.test_savings_movements where organization_id=p_org;
 select coalesce(jsonb_agg(h.item order by h.ts desc),'[]'::jsonb) into history from (
   select item,ts from (
    select value item,(value->>'created_at')::timestamptz ts from jsonb_array_elements(b->'transactions')
    union all select jsonb_build_object('id',id,'reference','SAV-'||member_id::text||'-'||id::text,'amount',amount,'transaction_type','transfer','status','completed','direction',case action when 'deposit' then 'debit' else 'credit' end,'description',case action when 'deposit' then 'Transfer to savings' else 'Release from savings' end,'created_at',created_at),created_at from public.test_savings_movements where organization_id=p_org and member_id=p_member
   ) x order by ts desc limit 20
 ) h;
 return b||jsonb_build_object('balance',(b->>'balance')::numeric+delta,'transactions',history,'member_wallet_funds',(b->>'member_wallet_funds')::numeric-held,'member_savings_funds',held);
end $$;
alter function public.move_member_savings(uuid,uuid,uuid,numeric,text,uuid,uuid) rename to move_live_member_savings;
create or replace function public.move_live_member_savings(p_member uuid,p_org uuid,p_plan uuid,p_amount numeric,p_action text,p_key uuid,p_request uuid default null)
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
  select coalesce(sum(amount),0) into reserved from public.withdrawal_requests where savings_plan_id=p_plan and member_id=p_member and organization_id=p_org and financial_mode='live' and status in ('pending','approved') and (p_request is null or id<>p_request);
  if coalesce(s.current_amount,0)-reserved<p_amount then raise exception 'Insufficient unreserved savings balance';end if;
  new_wallet:=w.balance+p_amount;new_savings:=s.current_amount-p_amount;
 end if;
 update public.member_wallets set balance=new_wallet,updated_at=now() where id=w.id;
 update public.savings_plans set current_amount=new_savings,lock_until_target=case when p_action='withdraw' and s.current_amount>=s.target_amount then false else lock_until_target end,status=case when target_amount>0 and new_savings>=target_amount then 'completed' else 'active' end,updated_at=now() where id=s.id;
 insert into public.transactions(organization_id,member_id,wallet_id,transaction_type,amount,balance_before,balance_after,status,payment_method,reference_number,description,metadata)
 values(p_org,p_member,w.id,'transfer',p_amount,w.balance,new_wallet,'completed','wallet',ref,case when p_action='deposit' then 'Transfer to savings: ' else 'Release from savings: ' end||s.plan_name,jsonb_build_object('direction',case when p_action='deposit' then 'debit' else 'credit' end,'savings_plan_id',s.id,'action',p_action,'savings_action',case when p_action='deposit' then 'savings_deposit' else 'savings_withdrawal' end,'withdrawal_request_id',p_request));
 return jsonb_build_object('success',true,'newSavingsBalance',new_savings,'newWalletBalance',new_wallet,'targetReached',new_savings>=s.target_amount);
end $$;

create function public.move_member_savings(p_member uuid,p_org uuid,p_plan uuid,p_amount numeric,p_action text,p_key uuid,p_request uuid default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare mode text; s public.savings_plans%rowtype; prior public.test_savings_movements%rowtype; available numeric; held numeric; reserved numeric; unlocked boolean;
begin
 perform 1 from public.organizations where id=p_org and status in ('active','approved') for update;if not found then raise exception 'Cooperative not found';end if;
 select case when secret_key like 'sk_test_%' then 'test' else 'live' end into mode from public.paystack_settings where organization_id=p_org;mode:=coalesce(mode,'live');
 if p_request is not null and not exists(select 1 from public.withdrawal_requests where id=p_request and organization_id=p_org and member_id=p_member and financial_mode=mode) then raise exception 'Savings request belongs to a different payment mode';end if;
 if mode='live' then
  if exists(select 1 from public.test_savings_movements where id=p_key) then raise exception 'Request belongs to a different payment mode';end if;
  return public.move_live_member_savings(p_member,p_org,p_plan,p_amount,p_action,p_key,p_request);
 end if;
 if p_key is null or p_action not in ('deposit','withdraw') or p_amount is null or p_amount<=0 or p_amount::text in ('NaN','Infinity','-Infinity') or round(p_amount,2)<>p_amount then raise exception 'Enter a valid amount with at most two decimal places';end if;
 perform 1 from public.members where id=p_member and organization_id=p_org and status in ('active','approved') for update;if not found then raise exception 'Active member not found';end if;
 select * into prior from public.test_savings_movements where id=p_key;
 if found then
  if prior.organization_id<>p_org or prior.member_id<>p_member or prior.savings_plan_id<>p_plan or prior.action<>p_action or prior.amount<>p_amount or prior.withdrawal_request_id is distinct from p_request then raise exception 'Request reference already used with different details';end if;
  return jsonb_build_object('success',true,'replayed',true,'newWalletBalance',(public.test_wallet_summary(p_org,p_member)->>'balance')::numeric,'newSavingsBalance',prior.savings_after);
 end if;
 if exists(select 1 from public.transactions where organization_id=p_org and member_id=p_member and reference_number='SAV-'||p_member::text||'-'||p_key::text) then raise exception 'Request belongs to a different payment mode';end if;
 select * into s from public.savings_plans where id=p_plan and organization_id=p_org and member_id=p_member for update;
 if not found or s.status not in ('active','completed') then raise exception 'Savings plan not available';end if;
 select coalesce(sum(case action when 'deposit' then amount else -amount end),0),coalesce(bool_or(action='withdraw' and savings_before>=s.target_amount),false) into held,unlocked from public.test_savings_movements where organization_id=p_org and member_id=p_member and savings_plan_id=p_plan;
 available:=(public.test_wallet_summary(p_org,p_member)->>'balance')::numeric;
 if p_action='deposit' then
  if s.target_amount>0 and held>=s.target_amount then raise exception 'Savings target already reached';end if;
  if available<p_amount then raise exception 'Insufficient wallet balance';end if;
 else
  if p_request is not null and not exists(select 1 from public.withdrawal_requests where id=p_request and organization_id=p_org and member_id=p_member and savings_plan_id=p_plan and amount=p_amount and status='approved' and release_destination='wallet') then raise exception 'Approved savings request required';end if;
  if p_request is null and s.lock_until_target and not unlocked and held<coalesce(s.target_amount,0) then raise exception 'Savings are locked until the target is reached';end if;
  if p_request is null and s.withdrawal_date>current_date then raise exception 'Savings are locked until the withdrawal date';end if;
  select coalesce(sum(amount),0) into reserved from public.withdrawal_requests where organization_id=p_org and member_id=p_member and savings_plan_id=p_plan and financial_mode='test' and status in ('pending','approved') and (p_request is null or id<>p_request);
  if held-reserved<p_amount then raise exception 'Insufficient unreserved savings balance';end if;
 end if;
 insert into public.test_savings_movements(id,organization_id,member_id,savings_plan_id,action,amount,wallet_before,wallet_after,savings_before,savings_after,withdrawal_request_id)
 values(p_key,p_org,p_member,p_plan,p_action,p_amount,available,available+case p_action when 'deposit' then -p_amount else p_amount end,held,held+case p_action when 'deposit' then p_amount else -p_amount end,p_request) returning * into prior;
 return jsonb_build_object('success',true,'newWalletBalance',prior.wallet_after,'newSavingsBalance',prior.savings_after,'targetReached',prior.savings_after>=s.target_amount);
end $$;
alter function public.request_member_savings_release(uuid,uuid,uuid,numeric,text) rename to request_live_member_savings_release;
create or replace function public.request_live_member_savings_release(p_member uuid,p_org uuid,p_plan uuid,p_amount numeric,p_reason text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare s public.savings_plans%rowtype; r public.withdrawal_requests%rowtype; reserved numeric;
begin
 if p_amount is null or p_amount<=0 or p_amount::text in ('NaN','Infinity','-Infinity') or round(p_amount,2)<>p_amount or length(trim(coalesce(p_reason,''))) not between 3 and 2000 then raise exception 'Enter a valid amount and reason';end if;
 perform 1 from public.members where id=p_member and organization_id=p_org and status in ('active','approved') for update;
 if not found then raise exception 'Active member not found';end if;
 select * into s from public.savings_plans where id=p_plan and member_id=p_member and organization_id=p_org for update;
 if not found or s.status not in ('active','completed') then raise exception 'Savings plan not available';end if;
 select coalesce(sum(amount),0) into reserved from public.withdrawal_requests where savings_plan_id=p_plan and organization_id=p_org and member_id=p_member and financial_mode='live' and status in ('pending','approved');
 if s.current_amount-reserved<p_amount then raise exception 'Insufficient unreserved savings balance';end if;
 insert into public.withdrawal_requests(member_id,organization_id,savings_plan_id,amount,reason,status,release_destination) values(p_member,p_org,p_plan,p_amount,trim(p_reason),'pending','wallet') returning * into r;
 return jsonb_build_object('success',true,'request',row_to_json(r));
end $$;

create function public.request_member_savings_release(p_member uuid,p_org uuid,p_plan uuid,p_amount numeric,p_reason text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare mode text;held numeric;reserved numeric;r public.withdrawal_requests%rowtype;
begin
 perform 1 from public.organizations where id=p_org and status in ('active','approved') for update;
 select case when secret_key like 'sk_test_%' then 'test' else 'live' end into mode from public.paystack_settings where organization_id=p_org;mode:=coalesce(mode,'live');
 if mode='live' then return public.request_live_member_savings_release(p_member,p_org,p_plan,p_amount,p_reason);end if;
 if p_amount is null or p_amount<=0 or p_amount::text in ('NaN','Infinity','-Infinity') or round(p_amount,2)<>p_amount or length(trim(coalesce(p_reason,'')))<3 then raise exception 'Valid amount and reason required';end if;
 perform 1 from public.members where id=p_member and organization_id=p_org and status in ('active','approved') for update;if not found then raise exception 'Active member not found';end if;
 perform 1 from public.savings_plans where id=p_plan and member_id=p_member and organization_id=p_org and status in ('active','completed') for update;if not found then raise exception 'Savings plan not available';end if;
 select coalesce(sum(case action when 'deposit' then amount else -amount end),0) into held from public.test_savings_movements where organization_id=p_org and member_id=p_member and savings_plan_id=p_plan;
 select coalesce(sum(amount),0) into reserved from public.withdrawal_requests where savings_plan_id=p_plan and organization_id=p_org and member_id=p_member and financial_mode='test' and status in ('pending','approved');
 if held-reserved<p_amount then raise exception 'Insufficient unreserved savings balance';end if;
 insert into public.withdrawal_requests(member_id,organization_id,savings_plan_id,amount,reason,status,release_destination,financial_mode)values(p_member,p_org,p_plan,p_amount,trim(p_reason),'pending','wallet','test')returning * into r;
 return jsonb_build_object('success',true,'request',row_to_json(r));
end $$;
alter function public.review_member_savings_release(uuid,uuid,uuid,text,text) rename to review_member_savings_release_base;
create function public.review_member_savings_release(p_org uuid,p_request uuid,p_actor uuid,p_action text,p_reason text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare mode text;
begin
 perform 1 from public.organizations where id=p_org and status in ('active','approved') for update;
 select case when secret_key like 'sk_test_%' then 'test' else 'live' end into mode from public.paystack_settings where organization_id=p_org;mode:=coalesce(mode,'live');
 if not exists(select 1 from public.withdrawal_requests where id=p_request and organization_id=p_org and financial_mode=mode) then raise exception 'Savings request is not available in the current payment mode';end if;
 return public.review_member_savings_release_base(p_org,p_request,p_actor,p_action,p_reason);
end $$;
alter function public.member_dashboard_totals(uuid,uuid) rename to member_dashboard_live_totals;
create function public.member_dashboard_totals(p_member uuid,p_org uuid) returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare b jsonb;held numeric;
begin
 b:=public.member_dashboard_live_totals(p_member,p_org);
 if exists(select 1 from public.paystack_settings where organization_id=p_org and secret_key like 'sk_test_%') then
 select coalesce(sum(case action when 'deposit' then amount else -amount end),0) into held from public.test_savings_movements where organization_id=p_org and member_id=p_member;
 b:=b||jsonb_build_object('personal_savings',held,'programme_savings',0,'active_personal_savings',(select count(*) from public.savings_plans sp where sp.organization_id=p_org and sp.member_id=p_member and sp.status in ('active','completed') and (sp.target_amount<=0 or (select coalesce(sum(case action when 'deposit' then amount else -amount end),0) from public.test_savings_movements where organization_id=p_org and member_id=p_member and savings_plan_id=sp.id)<sp.target_amount)));
 end if;return b;
end $$;
create function public.record_member_savings(p_org uuid,p_member uuid,p_plan uuid,p_amount numeric,p_key uuid,p_actor uuid,p_reason text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare mode text;prior public.member_savings_records%rowtype;result jsonb;
begin
 if p_key is null or p_amount is null or p_amount<=0 or p_amount::text in ('NaN','Infinity','-Infinity') or round(p_amount,2)<>p_amount then raise exception 'Invalid contribution amount';end if;
 perform 1 from public.organizations where id=p_org and status in ('active','approved') for update;
 if not exists(select 1 from public.organization_admins where organization_id=p_org and user_id=p_actor and status='active') then raise exception 'Cooperative owner required';end if;
 if length(trim(coalesce(p_reason,'')))<10 or length(p_reason)>1000 then raise exception 'A recording reason is required';end if;
 select case when secret_key like 'sk_test_%' then 'test' else 'live' end into mode from public.paystack_settings where organization_id=p_org;mode:=coalesce(mode,'live');
 select * into prior from public.member_savings_records where request_id=p_key;
 if found then
 if prior.organization_id<>p_org or prior.member_id<>p_member or prior.savings_plan_id<>p_plan or prior.amount<>p_amount or prior.actor_id<>p_actor or prior.reason<>trim(p_reason) or prior.financial_mode<>mode then raise exception 'Recording reference already used';end if;
 return jsonb_build_object('success',true,'replayed',true);end if;
 if exists(select 1 from public.test_savings_movements where id=p_key) or exists(select 1 from public.transactions where organization_id=p_org and member_id=p_member and reference_number='SAV-'||p_member::text||'-'||p_key::text) then raise exception 'Recording reference already used';end if;
 result:=public.move_member_savings(p_member,p_org,p_plan,p_amount,'deposit',p_key);
 insert into public.member_savings_records(request_id,organization_id,member_id,savings_plan_id,actor_id,amount,financial_mode,reason) values(p_key,p_org,p_member,p_plan,p_actor,p_amount,mode,trim(p_reason));
 return result;
end $$;
create function public.member_savings_snapshot(p_org uuid,p_member uuid default null,p_search text default '',p_offset integer default 0,p_limit integer default 100)
returns jsonb language sql stable security invoker set search_path='' as $$
with context as(select case when exists(select 1 from public.paystack_settings where organization_id=p_org and secret_key like 'sk_test_%') then 'test' else 'live' end mode),
filtered as(select s.*,m.full_name member_name,m.member_id member_reference from public.savings_plans s join public.members m on m.id=s.member_id and m.organization_id=s.organization_id where s.organization_id=p_org and (p_member is null or s.member_id=p_member) and (coalesce(p_search,'')='' or s.plan_name ilike '%'||p_search||'%' or m.member_id ilike '%'||p_search||'%' or m.full_name ilike '%'||p_search||'%')),
paged as(select * from filtered order by created_at desc,id offset greatest(p_offset,0) limit least(greatest(p_limit,1),500)),
projected as(select to_jsonb(p)||jsonb_build_object('name',p.plan_name,'target_date',p.withdrawal_date,'current_amount',case c.mode when 'test' then t.balance else coalesce(p.current_amount,0) end,'status',case when c.mode='test' and p.status in ('active','completed') then case when p.target_amount>0 and t.balance>=p.target_amount then 'completed' else 'active' end else p.status end,'savings_transactions',coalesce(h.items,'[]'::jsonb)) item from paged p cross join context c
 cross join lateral(select coalesce(sum(case action when 'deposit' then amount else -amount end),0) balance from public.test_savings_movements where organization_id=p_org and member_id=p.member_id and savings_plan_id=p.id)t
 cross join lateral(select jsonb_agg(x.item order by x.ts desc) items from (
 select jsonb_build_object('id',j.id,'transaction_type',j.action,'amount',j.amount,'reference','SAV-'||j.member_id::text||'-'||j.id::text,'created_at',j.created_at,'balance_before',j.wallet_before,'balance_after',j.wallet_after,'status','completed','recorded_by',r.actor_id,'reason',r.reason) item,j.created_at ts from public.test_savings_movements j left join public.member_savings_records r on r.request_id=j.id and r.organization_id=j.organization_id where c.mode='test' and j.organization_id=p_org and j.member_id=p.member_id and j.savings_plan_id=p.id
 union all select jsonb_build_object('id',j.id,'transaction_type',coalesce(j.metadata->>'action',case j.transaction_type when 'savings_deposit' then 'deposit' else 'withdraw' end),'amount',j.amount,'reference',j.reference_number,'created_at',j.created_at,'balance_before',j.balance_before,'balance_after',j.balance_after,'status',j.status,'recorded_by',r.actor_id,'reason',r.reason),j.created_at from public.transactions j left join public.member_savings_records r on j.reference_number='SAV-'||r.member_id::text||'-'||r.request_id::text and r.organization_id=j.organization_id where c.mode='live' and j.organization_id=p_org and j.member_id=p.member_id and j.metadata->>'savings_plan_id'=p.id::text order by ts desc limit 25
 )x)h)
select jsonb_build_object('mode',(select mode from context),'plans',coalesce((select jsonb_agg(item order by (item->>'created_at')::timestamptz desc,item->>'id') from projected),'[]'::jsonb),'total',(select count(*) from filtered),'hasMore',(select count(*) from filtered)>greatest(p_offset,0)+least(greatest(p_limit,1),500));
$$;
do $$ declare f regprocedure;begin
 for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('test_wallet_summary','move_member_savings','request_member_savings_release','review_member_savings_release','member_dashboard_totals','record_member_savings','member_savings_snapshot') loop
 execute format('revoke all on function %s from public,anon,authenticated',f);
 execute format('grant execute on function %s to service_role',f);
 end loop;
end $$;
create function public.savings_goal_balances(p_org uuid,p_plans uuid[]) returns table(id uuid,current_amount numeric) language sql stable security invoker set search_path='' as $$
 select s.id,case when exists(select 1 from public.paystack_settings where organization_id=p_org and secret_key like 'sk_test_%') then (select coalesce(sum(case action when 'deposit' then amount else -amount end),0) from public.test_savings_movements where organization_id=p_org and member_id=s.member_id and savings_plan_id=s.id) else coalesce(s.current_amount,0) end from public.savings_plans s where s.organization_id=p_org and s.id=any(p_plans);
$$;
revoke all on function public.savings_goal_balances(uuid,uuid[]) from public,anon,authenticated;
grant execute on function public.savings_goal_balances(uuid,uuid[]) to service_role;
