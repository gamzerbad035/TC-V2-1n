create table public.cooperative_payment_intents (
 id uuid primary key, organization_id uuid not null references public.organizations(id),
 created_by uuid not null, amount numeric(15,2) not null check(amount>0),
 reference text not null unique, created_at timestamptz not null default now()
);
create table public.cooperative_wallet_operations (
 id uuid primary key, organization_id uuid not null references public.organizations(id),
 actor_id uuid not null, kind text not null check(kind in ('deposit','transfer','payout')),
 amount numeric(15,2) not null check(amount>0), member_id uuid references public.members(id),
 reference text not null unique, status text not null check(status in ('pending','completed','failed')),
 note text, result jsonb not null default '{}', created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table public.cooperative_payment_intents enable row level security;
alter table public.cooperative_wallet_operations enable row level security;
revoke all on public.cooperative_payment_intents,public.cooperative_wallet_operations from public,anon,authenticated;
grant all on public.cooperative_payment_intents,public.cooperative_wallet_operations to service_role;
create index cooperative_ops_org_idx on public.cooperative_wallet_operations(organization_id,created_at desc);
create function public.cooperative_wallet_operation(p_id uuid,p_org uuid,p_actor uuid,p_kind text,p_amount numeric,p_member uuid,p_reference text,p_note text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare cw public.cooperative_wallets%rowtype; mw public.member_wallets%rowtype; prior public.cooperative_wallet_operations%rowtype; response jsonb; op_status text;
begin
 if p_kind not in ('deposit','transfer','payout') or p_amount is null or p_amount<=0 or round(p_amount,2)<>p_amount or p_amount::text in ('NaN','Infinity','-Infinity') then raise exception 'Invalid wallet operation';end if;
 -- Consistent locking: member -> member wallet -> cooperative wallet.
 if p_kind='transfer' then
 perform 1 from public.members where id=p_member and organization_id=p_org and status='active' for update;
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
create function public.settle_cooperative_payout(p_id uuid,p_org uuid,p_status text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare op public.cooperative_wallet_operations%rowtype; cw public.cooperative_wallets%rowtype;
begin
 if p_status not in ('completed','failed') then raise exception 'Invalid payout outcome';end if;
 select * into cw from public.cooperative_wallets where organization_id=p_org for update;
 select * into op from public.cooperative_wallet_operations where id=p_id and organization_id=p_org and kind='payout' for update;
 if not found then raise exception 'Payout not found';end if;
 if op.status<>'pending' then return op.status=p_status;end if;
 if p_status='failed' then update public.cooperative_wallets set balance=balance+op.amount,updated_at=now() where id=cw.id;
 else update public.cooperative_wallets set total_withdrawals=coalesce(total_withdrawals,0)+op.amount,updated_at=now() where id=cw.id;end if;
 update public.cooperative_wallet_operations set status=p_status,updated_at=now() where id=op.id;
 update public.transactions set status=p_status,updated_at=now() where reference_number=op.reference and organization_id=p_org and metadata->>'owner'='cooperative';
 return true;
end $$;
create function public.cooperative_funds_summary(p_org uuid) returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('member_wallet_funds',(select coalesce(sum(balance),0) from public.member_wallets where organization_id=p_org),
 'programme_savings',(select coalesce(sum(enrolled_amount),0) from public.member_program_enrollments where organization_id=p_org),
 'personal_savings',(select coalesce(sum(current_amount),0) from public.savings_plans where organization_id=p_org),
 'recorded_contributions',(select coalesce(sum(amount),0) from public.contributions where organization_id=p_org),
 'pending_payouts',(select coalesce(sum(amount),0) from public.cooperative_wallet_operations where organization_id=p_org and kind='payout' and status='pending'));
$$;
revoke all on function public.cooperative_wallet_operation(uuid,uuid,uuid,text,numeric,uuid,text,text),public.settle_cooperative_payout(uuid,uuid,text),public.cooperative_funds_summary(uuid) from public,anon,authenticated;
grant execute on function public.cooperative_wallet_operation(uuid,uuid,uuid,text,numeric,uuid,text,text),public.settle_cooperative_payout(uuid,uuid,text),public.cooperative_funds_summary(uuid) to service_role;

create function public.member_dashboard_totals(p_member uuid,p_org uuid) returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('personal_savings',(select coalesce(sum(current_amount),0) from public.savings_plans where member_id=p_member and organization_id=p_org),
 'programme_savings',(select coalesce(sum(enrolled_amount),0) from public.member_program_enrollments where member_id=p_member and organization_id=p_org),
 'outstanding_loans',(select coalesce(sum(balance),0) from public.loans where member_id=p_member and organization_id=p_org and status in ('active','disbursed','defaulted')),
 'active_loans',(select count(*) from public.loans where member_id=p_member and organization_id=p_org and status in ('active','disbursed','defaulted')),
 'pending_applications',(select count(*) from public.service_applications where member_id=p_member and organization_id=p_org and status='pending'));
$$;
revoke all on function public.member_dashboard_totals(uuid,uuid) from public,anon,authenticated;
grant execute on function public.member_dashboard_totals(uuid,uuid) to service_role;

create function public.review_cooperative_savings_request(p_id uuid,p_org uuid,p_actor uuid,p_action text,p_notes text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare req public.savings_contribution_requests%rowtype; e public.member_program_enrollments%rowtype; w public.member_wallets%rowtype; credit boolean;
begin
 if p_action not in ('approve','reject') then raise exception 'Invalid review action';end if;
 select * into req from public.savings_contribution_requests where id=p_id and organization_id=p_org;
 if not found then raise exception 'Request not found';end if;
 perform 1 from public.members where id=req.member_id and organization_id=p_org for update;
 select * into w from public.member_wallets where member_id=req.member_id and organization_id=p_org for update;
 select * into e from public.member_program_enrollments where id=req.enrollment_id and member_id=req.member_id and organization_id=p_org for update;
 if not found then raise exception 'Enrollment not found';end if;
 select * into req from public.savings_contribution_requests where id=p_id and organization_id=p_org for update;
 if req.status<>'pending' then return jsonb_build_object('success',true,'status',req.status,'replayed',true);end if;
 if p_action='approve' then
 if w.id is null then raise exception 'Member wallet not found';end if;
 credit:=req.request_type='withdrawal';
 if not credit and e.enrollment_status<>'active' then raise exception 'Enrollment is not active';end if;
 if credit and exists(select 1 from public.savings_programs p where p.id=e.program_id and p.lock_in_period_days>0 and e.enrollment_date+make_interval(days=>p.lock_in_period_days)>now()) then raise exception 'Programme savings are still locked';end if;
 if not credit and w.balance<req.amount then raise exception 'Insufficient member wallet balance';end if;
 if credit and e.enrolled_amount<req.amount then raise exception 'Insufficient programme savings balance';end if;
 update public.member_wallets set balance=balance+case when credit then req.amount else -req.amount end,updated_at=now() where id=w.id;
 update public.member_program_enrollments set enrolled_amount=enrolled_amount+case when credit then -req.amount else req.amount end,
 total_contributed=coalesce(total_contributed,0)+case when credit then 0 else req.amount end,
 contribution_count=coalesce(contribution_count,0)+case when credit then 0 else 1 end,last_contribution_date=case when credit then last_contribution_date else now() end,updated_at=now() where id=e.id;
 if not credit then
 insert into public.savings_contributions(enrollment_id,member_id,program_id,organization_id,amount,contribution_type,payment_method,status,processed_by,notes)
 values(e.id,req.member_id,e.program_id,p_org,req.amount,'manual','wallet','completed',p_actor,left(p_notes,500));
 update public.savings_programs set total_contributions_actual=coalesce(total_contributions_actual,0)+req.amount,updated_at=now() where id=e.program_id and organization_id=p_org;
 end if;
 insert into public.transactions(organization_id,member_id,wallet_id,transaction_type,amount,balance_before,balance_after,status,payment_method,reference_number,description,metadata)
 values(p_org,req.member_id,w.id,case when credit then 'transfer' else 'contribution' end,req.amount,w.balance,w.balance+case when credit then req.amount else -req.amount end,'completed','internal','SAV-'||req.id::text,case when credit then 'Programme savings released to wallet' else 'Contribution to programme savings' end,jsonb_build_object('savings_request_id',req.id,'direction',case when credit then 'credit' else 'debit' end));
 end if;
 update public.savings_contribution_requests set status=case when p_action='approve' then 'approved' else 'rejected' end,reviewed_by=p_actor,reviewed_at=now(),notes=left(p_notes,500),updated_at=now() where id=req.id;
 return jsonb_build_object('success',true,'status',case when p_action='approve' then 'approved' else 'rejected' end);
end $$;
create function public.cooperative_program_statistics(p_org uuid,p_program uuid) returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('total_enrollments',(select count(*) from public.member_program_enrollments where organization_id=p_org and program_id=p_program),
 'active_enrollments',(select count(*) from public.member_program_enrollments where organization_id=p_org and program_id=p_program and enrollment_status='active'),
 'total_amount_contributed',(select coalesce(sum(amount),0) from public.savings_contributions where organization_id=p_org and program_id=p_program and status='completed'),
 'total_contribution_transactions',(select count(*) from public.savings_contributions where organization_id=p_org and program_id=p_program and status='completed'),
 'last_contribution_date',(select max(contribution_date) from public.savings_contributions where organization_id=p_org and program_id=p_program and status='completed'),
 'trends',coalesce((select jsonb_agg(row_to_json(t)) from (select to_char(date_trunc('month',contribution_date),'YYYY-MM') as month,sum(amount) as total_amount,count(*) as contribution_count from public.savings_contributions where organization_id=p_org and program_id=p_program and status='completed' and contribution_date>=now()-interval '12 months' group by date_trunc('month',contribution_date) order by date_trunc('month',contribution_date))t),'[]'::jsonb));
$$;
revoke all on function public.review_cooperative_savings_request(uuid,uuid,uuid,text,text),public.cooperative_program_statistics(uuid,uuid) from public,anon,authenticated;
grant execute on function public.review_cooperative_savings_request(uuid,uuid,uuid,text,text),public.cooperative_program_statistics(uuid,uuid) to service_role;

alter table public.loan_types add column if not exists processing_fee_percent numeric(5,2) not null default 0 check(processing_fee_percent between 0 and 100);
alter table public.loan_types add column if not exists requires_guarantor boolean not null default false;
alter table public.loan_types add column if not exists num_guarantors_required integer not null default 0 check(num_guarantors_required between 0 and 2);
alter table public.loan_types add column if not exists min_savings_percent numeric(5,2) not null default 0 check(min_savings_percent between 0 and 100);
alter table public.loan_types add column if not exists images jsonb not null default '[]';

create function public.enroll_cooperative_program(p_member uuid,p_org uuid,p_program uuid,p_amount numeric,p_target numeric)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare p public.savings_programs%rowtype; w public.member_wallets%rowtype; e public.member_program_enrollments%rowtype; active_count integer;
begin
 if p_target is not null and (p_target<0 or p_target::text in ('NaN','Infinity','-Infinity')) then raise exception 'Invalid savings target';end if;
 if p_amount is null or p_amount<0 or p_amount::text in ('NaN','Infinity','-Infinity') or round(p_amount,2)<>p_amount then raise exception 'Invalid initial contribution';end if;
 perform 1 from public.members where id=p_member and organization_id=p_org and status='active' for update;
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
create function public.decide_cooperative_loan(p_org uuid,p_loan uuid,p_actor uuid,p_action text,p_notes text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare l public.loans%rowtype; outcome text;
begin
 if p_action not in ('approve','reject') then raise exception 'Invalid loan decision';end if;
 select * into l from public.loans where id=p_loan and organization_id=p_org for update;
 if not found then raise exception 'Loan not found';end if;
 outcome:=case when p_action='approve' then 'approved' else 'rejected' end;
 if l.status=outcome then return jsonb_build_object('success',true,'status',outcome,'replayed',true);end if;
 if l.status<>'pending' then raise exception 'Only pending loans can be reviewed';end if;
 update public.loans set status=outcome,approval_date=case when p_action='approve' then now() else null end,rejection_reason=case when p_action='reject' then left(p_notes,1000) else null end,reviewed_at=now(),updated_at=now() where id=l.id;
 insert into public.loan_status_history(loan_id,organization_id,old_status,new_status,changed_by,changed_by_type,notes) values(l.id,p_org,l.status,outcome,p_actor,'admin',left(p_notes,1000));
 return jsonb_build_object('success',true,'status',outcome);
end $$;
revoke all on function public.enroll_cooperative_program(uuid,uuid,uuid,numeric,numeric),public.decide_cooperative_loan(uuid,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.enroll_cooperative_program(uuid,uuid,uuid,numeric,numeric),public.decide_cooperative_loan(uuid,uuid,uuid,text,text) to service_role;
