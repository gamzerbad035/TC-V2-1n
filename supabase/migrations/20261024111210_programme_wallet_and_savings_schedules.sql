-- Existing enrolments/contributions remain live. Test programme rows are explicitly isolated.
alter table public.member_program_enrollments add column financial_mode text not null default 'live' check(financial_mode in ('test','live'));
alter table public.savings_contributions add column financial_mode text not null default 'live' check(financial_mode in ('test','live'));
alter table public.savings_contribution_requests add column financial_mode text not null default 'live' check(financial_mode in ('test','live'));
do $$declare c record;begin
 for c in select conname from pg_constraint where conrelid='public.member_program_enrollments'::regclass and contype='u' and pg_get_constraintdef(oid) in ('UNIQUE (program_id, member_id)','UNIQUE (member_id, program_id)') loop execute format('alter table public.member_program_enrollments drop constraint %I',c.conname);end loop;
end $$;
create unique index programme_member_mode_unique on public.member_program_enrollments(organization_id,program_id,member_id,financial_mode);
create table public.test_program_movements(
 reference text primary key,organization_id uuid not null references public.organizations(id),member_id uuid not null references public.members(id),enrollment_id uuid not null references public.member_program_enrollments(id),
 action text not null check(action in ('deposit','withdraw')),amount numeric(15,2) not null check(amount>0),wallet_before numeric(15,2) not null,wallet_after numeric(15,2) not null,created_at timestamptz not null default now()
);
create index test_program_owner on public.test_program_movements(organization_id,member_id,created_at desc);
create index test_program_enrollment on public.test_program_movements(enrollment_id);
alter table public.test_program_movements enable row level security;
revoke all on public.test_program_movements from public,anon,authenticated;grant all on public.test_program_movements to service_role;
create function public.active_wallet_mode(p_org uuid)returns text language sql stable security invoker set search_path='' as $$select coalesce((select case when secret_key like 'sk_test_%' then 'test' else 'live' end from public.paystack_settings where organization_id=p_org),'live')$$;
alter function public.test_wallet_summary(uuid,uuid) rename to test_wallet_personal_summary;
create function public.test_wallet_summary(p_org uuid,p_member uuid default null)returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare b jsonb;delta numeric;held numeric;h jsonb;
begin
 b:=public.test_wallet_personal_summary(p_org,p_member);
 select coalesce(sum(case action when 'deposit' then -amount else amount end),0) into delta from public.test_program_movements where organization_id=p_org and member_id=p_member;
 select coalesce(sum(case action when 'deposit' then amount else -amount end),0) into held from public.test_program_movements where organization_id=p_org;
 select coalesce(jsonb_agg(item order by ts desc),'[]'::jsonb) into h from (select * from (
 select value item,(value->>'created_at')::timestamptz ts from jsonb_array_elements(b->'transactions')
 union all select jsonb_build_object('id',reference,'reference',reference,'amount',amount,'transaction_type','contribution','status','completed','direction',case action when 'deposit' then 'debit' else 'credit' end,'description',case action when 'deposit' then 'Savings programme contribution' else 'Savings programme withdrawal' end,'created_at',created_at),created_at from public.test_program_movements where organization_id=p_org and member_id=p_member) x order by ts desc limit 20)y;
 return b||jsonb_build_object('balance',(b->>'balance')::numeric+delta,'member_wallet_funds',(b->>'member_wallet_funds')::numeric-held,'programme_savings_funds',held,'transactions',h);
end $$;
create or replace function public.check_enrollment_capacity()returns trigger language plpgsql set search_path='' as $$
declare capacity integer;used integer;begin
 select max_participants into capacity from public.savings_programs where id=new.program_id;
 select count(*) into used from public.member_program_enrollments where program_id=new.program_id and organization_id=new.organization_id and financial_mode=new.financial_mode and enrollment_status='active';
 if capacity is not null and used>=capacity then raise exception 'Programme is full';end if;return new;end $$;
create or replace function public.update_program_contribution_totals()returns trigger language plpgsql set search_path='' as $$
begin
 if new.financial_mode='live' then update public.savings_programs set total_contributions_actual=(select coalesce(sum(amount),0) from public.savings_contributions where program_id=new.program_id and financial_mode='live' and status='completed')where id=new.program_id and organization_id=new.organization_id;end if;
 update public.member_program_enrollments set total_contributed=(select coalesce(sum(amount),0) from public.savings_contributions where enrollment_id=new.enrollment_id and financial_mode=new.financial_mode and status='completed'),contribution_count=(select count(*) from public.savings_contributions where enrollment_id=new.enrollment_id and financial_mode=new.financial_mode and status='completed'),last_contribution_date=new.contribution_date where id=new.enrollment_id and organization_id=new.organization_id and financial_mode=new.financial_mode;
 return new;end $$;
create function public.move_programme_wallet(p_org uuid,p_member uuid,p_enrollment uuid,p_amount numeric,p_action text,p_reference text)returns jsonb language plpgsql security invoker set search_path='' as $$
declare mode text;e public.member_program_enrollments%rowtype;p public.savings_programs%rowtype;w public.member_wallets%rowtype;available numeric;prior public.test_program_movements%rowtype;t public.transactions%rowtype;
begin
 if p_action not in ('deposit','withdraw') or p_amount is null or p_amount<=0 or p_amount::text in ('NaN','Infinity','-Infinity') or round(p_amount,2)<>p_amount or nullif(p_reference,'') is null then raise exception 'Invalid programme movement';end if;
 perform 1 from public.organizations where id=p_org and status in ('active','approved') for update;if not found then raise exception 'Active cooperative required';end if;
 mode:=public.active_wallet_mode(p_org);
 perform 1 from public.members where id=p_member and organization_id=p_org and status in ('active','approved')for update;if not found then raise exception 'Active member required';end if;
 if mode='test' then
 select * into prior from public.test_program_movements where reference=p_reference;
 if found then if prior.organization_id<>p_org or prior.member_id<>p_member or prior.enrollment_id<>p_enrollment or prior.amount<>p_amount or prior.action<>p_action then raise exception 'Request reference already used';end if;return jsonb_build_object('success',true,'replayed',true);end if;
 if exists(select 1 from public.transactions where organization_id=p_org and member_id=p_member and reference_number=p_reference)then raise exception 'Reference belongs to another payment mode';end if;
 else
 if exists(select 1 from public.test_program_movements where reference=p_reference)then raise exception 'Reference belongs to another payment mode';end if;
 select * into t from public.transactions where organization_id=p_org and member_id=p_member and reference_number=p_reference;
 if found then if t.amount<>p_amount or t.metadata->>'enrollment_id' is distinct from p_enrollment::text or t.metadata->>'programme_action' is distinct from p_action then raise exception 'Request reference already used';end if;return jsonb_build_object('success',true,'replayed',true);end if;
 end if;
 select * into e from public.member_program_enrollments where id=p_enrollment and member_id=p_member and organization_id=p_org and financial_mode=mode for update;if not found then raise exception 'Enrolment not available in the current payment mode';end if;
 select * into p from public.savings_programs where id=e.program_id and organization_id=p_org for update;if not found then raise exception 'Programme not found';end if;
 if p_action='deposit' then
 if e.enrollment_status<>'active' or not p.is_active then raise exception 'Programme enrolment is not active';end if;
 if coalesce(e.maturity_date,p.maturity_date)<(now() at time zone 'Africa/Lagos')::date then raise exception 'Programme has matured';end if;
 if p_amount<coalesce(p.minimum_contribution,0) and p_amount is distinct from (e.target_amount-e.enrolled_amount) or p.maximum_contribution is not null and p_amount>p.maximum_contribution then raise exception 'Contribution is outside programme limits';end if;
 if e.target_amount>0 and e.enrolled_amount+p_amount>e.target_amount then raise exception 'Contribution exceeds the remaining savings target';end if;
 else
 if e.enrolled_amount<p_amount then raise exception 'Insufficient programme savings balance';end if;
 if p.lock_in_period_days>0 and e.enrollment_date+make_interval(days=>p.lock_in_period_days)>now() then raise exception 'Programme savings are still locked';end if;
 if e.maturity_date>(now() at time zone 'Africa/Lagos')::date then raise exception 'Programme savings have not matured';end if;
 end if;
 if mode='test' then available:=(public.test_wallet_summary(p_org,p_member)->>'balance')::numeric;
 else select * into w from public.member_wallets where organization_id=p_org and member_id=p_member for update;if not found or w.balance is null then raise exception 'Member wallet unavailable';end if;available:=w.balance;end if;
 if p_action='deposit' and available<p_amount then raise exception 'Insufficient member wallet balance';end if;
 if mode='test' then insert into public.test_program_movements(reference,organization_id,member_id,enrollment_id,action,amount,wallet_before,wallet_after)values(p_reference,p_org,p_member,p_enrollment,p_action,p_amount,available,available+case p_action when 'deposit' then -p_amount else p_amount end);
 else update public.member_wallets set balance=available+case p_action when 'deposit' then -p_amount else p_amount end,updated_at=now()where id=w.id;
 insert into public.transactions(organization_id,member_id,wallet_id,transaction_type,amount,balance_before,balance_after,status,payment_method,reference_number,description,metadata)values(p_org,p_member,w.id,'contribution',p_amount,available,available+case p_action when 'deposit' then -p_amount else p_amount end,'completed','wallet',p_reference,'Savings programme movement',jsonb_build_object('direction',case p_action when 'deposit' then 'debit' else 'credit' end,'enrollment_id',e.id,'program_id',p.id,'programme_action',p_action));end if;
 update public.member_program_enrollments set enrolled_amount=enrolled_amount+case p_action when 'deposit' then p_amount else -p_amount end,updated_at=now()where id=e.id;
 if p_action='deposit' then insert into public.savings_contributions(enrollment_id,member_id,program_id,organization_id,amount,contribution_type,payment_method,status,transaction_reference,financial_mode)values(e.id,p_member,p.id,p_org,p_amount,'manual','wallet','completed',p_reference,mode);end if;
 return jsonb_build_object('success',true,'newWalletBalance',available+case p_action when 'deposit' then -p_amount else p_amount end);
end $$;
create or replace function public.contribute_member_program(p_member uuid,p_org uuid,p_enrollment uuid,p_program uuid,p_amount numeric,p_key uuid)returns jsonb language plpgsql security invoker set search_path='' as $$
begin
 if p_key is null or not exists(select 1 from public.member_program_enrollments where id=p_enrollment and member_id=p_member and program_id=p_program and organization_id=p_org and financial_mode=public.active_wallet_mode(p_org))then raise exception 'Valid enrolment and reference required';end if;
 return public.move_programme_wallet(p_org,p_member,p_enrollment,p_amount,'deposit','PROG-'||p_member::text||'-'||p_key::text);
end $$;
create or replace function public.enroll_cooperative_program(p_member uuid,p_org uuid,p_program uuid,p_amount numeric,p_target numeric)returns jsonb language plpgsql security invoker set search_path='' as $$
declare mode text;p public.savings_programs%rowtype;e public.member_program_enrollments%rowtype;n integer;r jsonb;
begin
 if p_amount is null or p_amount<0 or p_amount::text in ('NaN','Infinity','-Infinity') or round(p_amount,2)<>p_amount or p_target is not null and (p_target<p_amount or p_target<=0 or p_target::text in ('NaN','Infinity','-Infinity') or round(p_target,2)<>p_target)then raise exception 'Invalid initial contribution or target';end if;
 perform 1 from public.organizations where id=p_org and status in ('active','approved')for update;if not found then raise exception 'Active cooperative required';end if;mode:=public.active_wallet_mode(p_org);
 perform 1 from public.members where id=p_member and organization_id=p_org and status in ('active','approved')for update;if not found then raise exception 'Active member required';end if;
 select * into p from public.savings_programs where id=p_program and organization_id=p_org for update;if not found then raise exception 'Programme not found';end if;
 select * into e from public.member_program_enrollments where organization_id=p_org and member_id=p_member and program_id=p_program and financial_mode=mode;
 if found then return jsonb_build_object('success',true,'enrollment',row_to_json(e),'replayed',true);end if;
 if not p.is_active or not p.enrollment_open or p.enrollment_start_date>now() or p.enrollment_end_date<now() or p.maturity_date<(now() at time zone 'Africa/Lagos')::date then raise exception 'Programme is not open for enrolment';end if;
 select count(*) into n from public.member_program_enrollments where organization_id=p_org and program_id=p_program and financial_mode=mode and enrollment_status='active';if p.max_participants is not null and n>=p.max_participants then raise exception 'Programme is full';end if;
 insert into public.member_program_enrollments(program_id,member_id,organization_id,enrolled_amount,total_contributed,target_amount,enrollment_status,maturity_date,financial_mode)values(p_program,p_member,p_org,0,0,p_target,'active',p.maturity_date,mode)returning * into e;
 if p_amount>0 then r:=public.move_programme_wallet(p_org,p_member,e.id,p_amount,'deposit','ENROL-'||e.id::text);end if;
 if mode='live' then update public.savings_programs set current_participants=n+1 where id=p_program;end if;
 select * into e from public.member_program_enrollments where id=e.id;
 return jsonb_build_object('success',true,'enrollment',row_to_json(e));
end $$;
create or replace function public.review_cooperative_savings_request(p_id uuid,p_org uuid,p_actor uuid,p_action text,p_notes text)returns jsonb language plpgsql security invoker set search_path='' as $$
declare r public.savings_contribution_requests%rowtype;e public.member_program_enrollments%rowtype;result jsonb;
begin
 if p_action not in ('approve','reject')then raise exception 'Invalid decision';end if;
 perform 1 from public.organizations where id=p_org for update;
 if not exists(select 1 from public.organization_admins where organization_id=p_org and user_id=p_actor and status='active')then raise exception 'Cooperative owner required';end if;
 select * into r from public.savings_contribution_requests where id=p_id and organization_id=p_org and financial_mode=public.active_wallet_mode(p_org)for update;if not found then raise exception 'Request not found in current payment mode';end if;
 if r.status<>'pending' then return jsonb_build_object('success',true,'status',r.status,'replayed',true);end if;
 select * into e from public.member_program_enrollments where id=r.enrollment_id and organization_id=p_org and member_id=r.member_id and financial_mode=r.financial_mode;
 if not found then raise exception 'Enrolment not found';end if;
 if p_action='approve' then result:=public.move_programme_wallet(p_org,r.member_id,e.id,r.amount,case r.request_type when 'withdrawal' then 'withdraw' else 'deposit' end,'REQ-'||r.id::text);end if;
 update public.savings_contribution_requests set status=case p_action when 'approve' then 'approved' else 'rejected' end,reviewed_by=p_actor,reviewed_at=now(),notes=left(p_notes,500),updated_at=now()where id=r.id;
 return jsonb_build_object('success',true,'status',case p_action when 'approve' then 'approved' else 'rejected' end);
end $$;
-- Totals always reflect the selected ledger, never the other mode's programme savings.
alter function public.member_dashboard_totals(uuid,uuid) rename to member_dashboard_personal_totals;
create function public.member_dashboard_totals(p_member uuid,p_org uuid)returns jsonb language sql stable security invoker set search_path='' as $$select public.member_dashboard_personal_totals(p_member,p_org)||jsonb_build_object('programme_savings',(select coalesce(sum(enrolled_amount),0)from public.member_program_enrollments where organization_id=p_org and member_id=p_member and financial_mode=public.active_wallet_mode(p_org)))$$;
create function public.programme_mode_metrics(p_org uuid,p_programs uuid[])returns table(id uuid,current_participants bigint,total_contributions_actual numeric)language sql stable security invoker set search_path='' as $$select p.id,(select count(*)from public.member_program_enrollments where organization_id=p_org and program_id=p.id and financial_mode=public.active_wallet_mode(p_org)and enrollment_status='active'),(select coalesce(sum(amount),0)from public.savings_contributions where organization_id=p_org and program_id=p.id and financial_mode=public.active_wallet_mode(p_org)and status='completed')from public.savings_programs p where p.organization_id=p_org and p.id=any(p_programs)$$;
-- New schedules require fresh member authorization; legacy flags are never activated.
create table public.savings_schedules(
 id uuid primary key default gen_random_uuid(),organization_id uuid not null references public.organizations(id),member_id uuid not null references public.members(id),
 target_kind text not null check(target_kind in ('goal','programme')),target_id uuid not null,financial_mode text not null check(financial_mode in ('test','live')),
 amount numeric(15,2) not null check(amount>0),frequency text not null check(frequency in ('daily','weekly','monthly')),start_date date not null,end_date date,next_run_date date not null,
 status text not null check(status in ('active','paused','completed')),version integer not null default 1,consented_at timestamptz not null,last_run_date date,last_result text,created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 unique(organization_id,member_id,target_kind,target_id,financial_mode),check(end_date is null or end_date>=start_date)
);
create index savings_schedule_due on public.savings_schedules(status,next_run_date);
create index savings_schedule_member on public.savings_schedules(member_id);
create index savings_schedule_org on public.savings_schedules(organization_id);
create table public.savings_schedule_attempts(
 id uuid primary key default gen_random_uuid(),schedule_id uuid not null references public.savings_schedules(id),scheduled_for date not null,version integer not null,
 status text not null check(status in ('processing','completed','skipped')),amount numeric(15,2),reason text,created_at timestamptz not null default now(),unique(schedule_id,scheduled_for,version)
);
alter table public.savings_schedules enable row level security;alter table public.savings_schedule_attempts enable row level security;
revoke all on public.savings_schedules,public.savings_schedule_attempts from public,anon,authenticated;
grant all on public.savings_schedules,public.savings_schedule_attempts to service_role;
create function public.next_savings_date(p_anchor date,p_frequency text,p_after date)returns date language plpgsql immutable set search_path='' as $$
declare months integer;base date;candidate date;day integer;
begin
 if p_frequency='daily' then return greatest(p_after+1,p_anchor);end if;
 if p_frequency='weekly' then return p_anchor+(greatest(floor((p_after-p_anchor)::numeric/7)::integer+1,0)*7);end if;
 if p_frequency<>'monthly' then raise exception 'Invalid savings frequency';end if;
 months:=greatest((extract(year from p_after)-extract(year from p_anchor))::integer*12+(extract(month from p_after)-extract(month from p_anchor))::integer,0);
 base:=(date_trunc('month',p_anchor)+make_interval(months=>months))::date;day:=extract(day from p_anchor)::integer;
 candidate:=base+least(day,extract(day from(base+interval '1 month - 1 day'))::integer)-1;
 if candidate<=p_after then base:=(base+interval '1 month')::date;candidate:=base+least(day,extract(day from(base+interval '1 month - 1 day'))::integer)-1;end if;
 return candidate;
end $$;
create function public.configure_savings_schedule(p_org uuid,p_member uuid,p_kind text,p_target uuid,p_amount numeric,p_frequency text,p_start date,p_end date,p_consent boolean)returns jsonb language plpgsql security invoker set search_path='' as $$
declare mode text;result public.savings_schedules%rowtype;maturity date;minimum numeric;maximum numeric;today date:=(now() at time zone 'Africa/Lagos')::date;
begin
 if p_consent is distinct from true or p_amount is null or p_amount<=0 or p_amount::text in ('NaN','Infinity','-Infinity') or round(p_amount,2)<>p_amount or p_frequency not in ('daily','weekly','monthly') or p_start is null or p_end<p_start or p_end<today then raise exception 'Confirm consent, a valid amount, frequency and future schedule dates';end if;
 perform 1 from public.organizations where id=p_org and status in ('active','approved')for update;if not found then raise exception 'Active cooperative required';end if;mode:=public.active_wallet_mode(p_org);
 if p_start<today and not exists(select 1 from public.savings_schedules where organization_id=p_org and member_id=p_member and target_kind=p_kind and target_id=p_target and financial_mode=mode and start_date=p_start)then raise exception 'Choose a current or future start date';end if;
 perform 1 from public.members where id=p_member and organization_id=p_org and status in ('active','approved')for update;if not found then raise exception 'Active member required';end if;
 if p_kind='goal' then
 select withdrawal_date into maturity from public.savings_plans where id=p_target and member_id=p_member and organization_id=p_org and status in ('active','completed');if not found then raise exception 'Savings goal not found';end if;
 elsif p_kind='programme' then
 select coalesce(e.maturity_date,p.maturity_date),p.minimum_contribution,p.maximum_contribution into maturity,minimum,maximum from public.member_program_enrollments e join public.savings_programs p on p.id=e.program_id and p.organization_id=e.organization_id where e.id=p_target and e.member_id=p_member and e.organization_id=p_org and e.financial_mode=mode and e.enrollment_status='active' and p.is_active and p.auto_deduct_enabled and (p.contribution_frequency='flexible' or p.contribution_frequency=p_frequency);
 if not found then raise exception 'This programme does not allow automatic contributions at this frequency, or the enrolment is inactive';end if;
 if p_amount<coalesce(minimum,0) or maximum is not null and p_amount>maximum then raise exception 'Scheduled amount is outside programme limits';end if;
 else raise exception 'Invalid schedule target';end if;
 if maturity is not null and (p_start>maturity or p_end>maturity)then raise exception 'Schedule dates must not exceed the savings maturity or withdrawal date';end if;
 insert into public.savings_schedules(organization_id,member_id,target_kind,target_id,financial_mode,amount,frequency,start_date,end_date,next_run_date,status,consented_at)
 values(p_org,p_member,p_kind,p_target,mode,p_amount,p_frequency,p_start,coalesce(p_end,maturity),case when p_start<today then public.next_savings_date(p_start,p_frequency,today-1)else p_start end,'active',now())
 on conflict(organization_id,member_id,target_kind,target_id,financial_mode)do update set amount=excluded.amount,frequency=excluded.frequency,start_date=excluded.start_date,end_date=excluded.end_date,next_run_date=case when savings_schedules.last_run_date>=today then public.next_savings_date(excluded.start_date,excluded.frequency,today)else excluded.next_run_date end,status='active',version=savings_schedules.version+1,consented_at=now(),updated_at=now()
 returning * into result;
 insert into public.savings_schedule_events(schedule_id,organization_id,member_id,event,details)values(result.id,p_org,p_member,'member.authorized',to_jsonb(result));
 return to_jsonb(result);
end $$;
create function public.process_savings_schedule(p_id uuid,p_today date default null)returns jsonb language plpgsql security invoker set search_path='' as $$
<<worker>>
declare s public.savings_schedules%rowtype;a public.savings_schedule_attempts%rowtype;today date:=coalesce(p_today,(now() at time zone 'Africa/Lagos')::date);o uuid;held numeric;target numeric;amount numeric;deadline date;result jsonb;failure text;nextdate date;target_status text;
begin
 select organization_id into o from public.savings_schedules where id=p_id;if not found then return null;end if;
 perform 1 from public.organizations where id=o for update;
 select * into s from public.savings_schedules where id=p_id for update;
 if s.status<>'active' or s.next_run_date>today or s.last_run_date=today then return null;end if;
 if s.financial_mode<>public.active_wallet_mode(o)then update public.savings_schedules set status='paused',last_result='payment_mode_changed',updated_at=now()where id=p_id;return null;end if;
 if not exists(select 1 from public.organizations where id=o and status in ('active','approved') and subscription_status in ('active','trial') and subscription_end_date>now())or not exists(select 1 from public.members where id=s.member_id and organization_id=o and status in ('active','approved'))then update public.savings_schedules set status='paused',last_result='account_unavailable',updated_at=now()where id=p_id;return null;end if;
 if s.target_kind='goal' then
 select b.current_amount,g.target_amount,g.withdrawal_date,g.status into held,target,deadline,target_status from public.savings_plans g cross join lateral public.savings_goal_balances(o,array[g.id])b where g.id=s.target_id and g.member_id=s.member_id and g.organization_id=o;
 else select e.enrolled_amount,e.target_amount,coalesce(e.maturity_date,p.maturity_date),case when p.is_active and p.auto_deduct_enabled and (p.contribution_frequency='flexible' or p.contribution_frequency=s.frequency) then e.enrollment_status else 'inactive' end into held,target,deadline,target_status from public.member_program_enrollments e join public.savings_programs p on p.id=e.program_id and p.organization_id=e.organization_id where e.id=s.target_id and e.member_id=s.member_id and e.organization_id=o and e.financial_mode=s.financial_mode;end if;
 if held is null or target_status not in ('active','completed')then update public.savings_schedules set status='paused',last_result='savings_unavailable',updated_at=now()where id=p_id;return null;end if;
 if s.end_date<today or deadline<today or target>0 and held>=target then update public.savings_schedules set status='completed',last_result=case when target>0 and held>=target then 'target_reached' else 'date_ended' end,updated_at=now()where id=p_id;return null;end if;
 amount:=case when target>0 then least(s.amount,target-held)else s.amount end;
 insert into public.savings_schedule_attempts(schedule_id,scheduled_for,version,status,amount)values(s.id,s.next_run_date,s.version,'processing',amount)on conflict do nothing returning * into a;if not found then return null;end if;
 begin
 if s.target_kind='goal' then result:=public.move_member_savings(s.member_id,o,s.target_id,amount,'deposit',a.id);
 else result:=public.contribute_member_program(s.member_id,o,s.target_id,(select program_id from public.member_program_enrollments where id=s.target_id),amount,a.id);
 update public.savings_contributions set notes='Automatic contribution authorized by member' where organization_id=o and member_id=s.member_id and transaction_reference='PROG-'||s.member_id::text||'-'||a.id::text;
 end if;
 update public.savings_schedule_attempts set status='completed'where id=a.id;
 exception when others then
 failure:=case when sqlstate='P0001' and sqlerrm ilike '%insufficient%wallet%' then 'insufficient_wallet_balance' else 'contribution_unavailable' end;
 update public.savings_schedule_attempts set status='skipped',reason=failure where id=a.id;
 end;
 nextdate:=public.next_savings_date(s.start_date,s.frequency,today);
 update public.savings_schedules set next_run_date=nextdate,last_run_date=today,last_result=coalesce(failure,'completed'),status=case when failure is null and target>0 and held+worker.amount>=target or nextdate>s.end_date or nextdate>deadline then 'completed' else 'active' end,updated_at=now()where id=s.id;
 insert into public.notifications(organization_id,member_id,notification_type,title,message,related_entity_type,related_entity_id,is_read)values(o,s.member_id,'savings_schedule',case when failure is null then 'Scheduled savings completed' else 'Scheduled savings skipped' end,case when failure is null then 'Your authorized wallet contribution of NGN '||amount::text||' was completed.' when failure='insufficient_wallet_balance' then 'Your scheduled contribution was skipped because your wallet balance was insufficient. No funds were deducted. Next scheduled date: '||nextdate::text else 'Your scheduled contribution could not be completed. No funds were deducted. Review your savings schedule.' end,'savings_schedule',s.id,false);
 return jsonb_build_object('id',a.id,'organization_id',o,'member_id',s.member_id,'kind',s.target_kind,'mode',s.financial_mode,'amount',amount,'status',case when failure is null then 'completed' else 'skipped' end,'reason',failure);
end $$;
create function public.run_due_savings_schedules(p_limit integer default 100)returns jsonb language plpgsql security invoker set search_path='' as $$
declare r record;item jsonb;results jsonb:='[]';examined integer:=0;begin
 for r in select id from public.savings_schedules where status='active' and next_run_date<=(now() at time zone 'Africa/Lagos')::date and(last_run_date is null or last_run_date<(now() at time zone 'Africa/Lagos')::date)order by next_run_date,id limit least(greatest(p_limit,1),1000)loop
 examined:=examined+1;item:=public.process_savings_schedule(r.id);if item is not null then results:=results||jsonb_build_array(item);end if;
 end loop;return jsonb_build_object('items',results,'scanned',examined);
end $$;

create or replace function public.cooperative_program_statistics(p_org uuid,p_program uuid) returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('total_enrollments',(select count(*) from public.member_program_enrollments where organization_id=p_org and program_id=p_program and financial_mode=public.active_wallet_mode(p_org)),
 'active_enrollments',(select count(*) from public.member_program_enrollments where organization_id=p_org and program_id=p_program and financial_mode=public.active_wallet_mode(p_org) and enrollment_status='active'),
 'total_amount_contributed',(select coalesce(sum(amount),0) from public.savings_contributions where organization_id=p_org and program_id=p_program and financial_mode=public.active_wallet_mode(p_org) and status='completed'),
 'total_contribution_transactions',(select count(*) from public.savings_contributions where organization_id=p_org and program_id=p_program and financial_mode=public.active_wallet_mode(p_org) and status='completed'),
 'last_contribution_date',(select max(contribution_date) from public.savings_contributions where organization_id=p_org and program_id=p_program and financial_mode=public.active_wallet_mode(p_org) and status='completed'),
 'trends',coalesce((select jsonb_agg(row_to_json(t)) from (select to_char(date_trunc('month',contribution_date),'YYYY-MM') as month,sum(amount) as total_amount,count(*) as contribution_count from public.savings_contributions where organization_id=p_org and program_id=p_program and financial_mode=public.active_wallet_mode(p_org) and status='completed' and contribution_date>=now()-interval '12 months' group by date_trunc('month',contribution_date) order by date_trunc('month',contribution_date))t),'[]'::jsonb));
$$;
create function public.request_programme_release(p_org uuid,p_member uuid,p_enrollment uuid,p_amount numeric,p_reason text,p_key uuid default null)returns jsonb language plpgsql security invoker set search_path='' as $$
declare e public.member_program_enrollments%rowtype;reserved numeric;r public.savings_contribution_requests%rowtype;
begin
 if p_amount is null or p_amount<=0 or p_amount::text in ('NaN','Infinity','-Infinity') or round(p_amount,2)<>p_amount or length(trim(coalesce(p_reason,'')))<3 then raise exception 'Valid amount and reason required';end if;
 perform 1 from public.organizations where id=p_org for update;
 perform 1 from public.members where id=p_member and organization_id=p_org and status in ('active','approved')for update;if not found then raise exception 'Active member required';end if;
 select * into e from public.member_program_enrollments where id=p_enrollment and organization_id=p_org and member_id=p_member and financial_mode=public.active_wallet_mode(p_org)for update;if not found then raise exception 'Enrolment not found';end if;
 if p_key is not null then select * into r from public.savings_contribution_requests where id=p_key;if found then if r.organization_id<>p_org or r.member_id<>p_member or r.enrollment_id<>p_enrollment or r.amount<>p_amount or r.reason<>trim(p_reason) then raise exception 'Request reference already used';end if;return jsonb_build_object('success',true,'request',to_jsonb(r),'replayed',true);end if;end if;
 select coalesce(sum(amount),0)into reserved from public.savings_contribution_requests where organization_id=p_org and member_id=p_member and enrollment_id=e.id and financial_mode=e.financial_mode and request_type='withdrawal' and status='pending';
 if e.enrolled_amount-reserved<p_amount then raise exception 'Insufficient unreserved programme savings';end if;
 insert into public.savings_contribution_requests(id,organization_id,member_id,enrollment_id,request_type,amount,reason,status,financial_mode)values(coalesce(p_key,gen_random_uuid()),p_org,p_member,e.id,'withdrawal',p_amount,trim(p_reason),'pending',e.financial_mode)returning * into r;
 return jsonb_build_object('success',true,'request',to_jsonb(r));
end $$;
-- Private worker/mutation/read functions: no client may invoke them directly.
do $$declare f regprocedure;begin
 for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('active_wallet_mode','test_wallet_summary','move_programme_wallet','contribute_member_program','enroll_cooperative_program','review_cooperative_savings_request','member_dashboard_totals','programme_mode_metrics','next_savings_date','configure_savings_schedule','process_savings_schedule','run_due_savings_schedules','request_programme_release')loop
 execute format('revoke all on function %s from public,anon,authenticated',f);execute format('grant execute on function %s to service_role',f);end loop;
end $$;
create table public.savings_schedule_events(
 id uuid primary key default gen_random_uuid(),schedule_id uuid not null references public.savings_schedules(id),organization_id uuid not null references public.organizations(id),member_id uuid not null references public.members(id),event text not null,details jsonb not null,created_at timestamptz not null default now()
);
create index savings_schedule_events_owner on public.savings_schedule_events(organization_id,member_id,created_at desc);
create index savings_schedule_events_schedule on public.savings_schedule_events(schedule_id);
alter table public.savings_schedule_events enable row level security;revoke all on public.savings_schedule_events from public,anon,authenticated;grant all on public.savings_schedule_events to service_role;
create function public.pause_savings_schedule(p_org uuid,p_member uuid,p_id uuid)returns boolean language plpgsql security invoker set search_path='' as $$
declare s public.savings_schedules%rowtype;begin
 perform 1 from public.organizations where id=p_org for update;
 update public.savings_schedules set status='paused',updated_at=now()where id=p_id and organization_id=p_org and member_id=p_member returning * into s;if not found then return false;end if;
 insert into public.savings_schedule_events(schedule_id,organization_id,member_id,event,details)values(s.id,p_org,p_member,'member.paused',jsonb_build_object('version',s.version));return true;
end $$;
revoke all on function public.pause_savings_schedule(uuid,uuid,uuid)from public,anon,authenticated;grant execute on function public.pause_savings_schedule(uuid,uuid,uuid)to service_role;
-- Align personal savings lock dates with member-facing Nigerian financial dates.
do $$declare f regprocedure;definition text;begin
 for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('move_live_member_savings','move_member_savings')loop
 definition:=pg_get_functiondef(f::oid);definition:=replace(definition,'s.withdrawal_date>current_date','s.withdrawal_date>(now() at time zone ''Africa/Lagos'')::date');execute definition;
 end loop;
end $$;
