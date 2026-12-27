-- After member_lending_identity.sql. Existing approvals retain their validity.
alter table public.member_identity_reviews
 drop constraint member_identity_reviews_method_check,
 add constraint member_identity_reviews_method_check check(method in ('in_person','prembly','ninja','ninja_review'));

-- Store neither the one-time URL nor the member's NIN, registry record or biometric evidence.
create table public.ninja_member_attempts(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 member_id uuid not null references public.members(id) on delete cascade,
 started_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '1 hour',
 flow_id text not null check(flow_id ~ '^vf_[a-zA-Z0-9_-]+$'),
 session_id text unique check(session_id ~ '^vs_[a-zA-Z0-9_-]+$'),
 state text not null default 'starting' check(state in ('starting','pending','invalidated','failed','verified','review','unavailable')),
 check(state not in ('pending','verified','review') or session_id is not null)
);
alter table public.ninja_member_attempts enable row level security;
revoke all on public.ninja_member_attempts from public,anon,authenticated,service_role;
grant select,insert,update on public.ninja_member_attempts to service_role;
create index ninja_member_latest on public.ninja_member_attempts(organization_id,member_id,started_at desc);
create index ninja_daily_limit on public.ninja_member_attempts(started_at);

create function public.ninja_member_start(p_org uuid,p_member uuid,p_flow text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare m public.members%rowtype; attempt uuid;
begin
 select * into m from public.members where id=p_member and organization_id=p_org and status in ('active','approved') for update;
 if not found or nullif(trim(m.first_name),'') is null or nullif(trim(m.last_name),'') is null or m.date_of_birth is null then
   raise exception 'Confirm your first name, last name and date of birth with your cooperative first.';
 end if;
 if not exists(select 1 from public.organizations where id=p_org and status in ('active','approved') and subscription_status='active'
   and subscription_end_date>now() and subscription_plan in ('standard_monthly','standard_annual','premium_monthly','premium_annual'))
 then raise exception 'Online checks require an active Standard or Premium plan.'; end if;
 if public.member_identity_current(p_org,p_member) or exists(select from public.member_identity_reviews where organization_id=p_org and member_id=p_member and state='pending')
 then raise exception 'You already have a current or pending check.';end if;
 -- One shared wallet. Serialize reservations before issuing a single-use link.
 perform pg_catalog.pg_advisory_xact_lock(451997531);
 if exists(select from public.ninja_member_attempts where organization_id=p_org and member_id=p_member
     and started_at>now()-interval '24 hours' and state<>'unavailable')
 then raise exception 'One online check is available per 24 hours. Check your result or request an in-person review.';end if;
 if (select count(*) from public.ninja_member_attempts where started_at>now()-interval '24 hours' and state<>'unavailable')>=10
 then raise exception 'Online checks have reached the daily limit. Request in-person review or try later.';end if;
 insert into public.ninja_member_attempts(organization_id,member_id,flow_id)values(p_org,p_member,p_flow) returning id into attempt;
 return jsonb_build_object('id',attempt,'values',jsonb_build_object('first_name',trim(m.first_name),'last_name',trim(m.last_name),'date_of_birth',m.date_of_birth));
end $$;

create function public.ninja_member_finish(p_org uuid,p_member uuid,p_attempt uuid,p_session text,p_outcome text)
returns text language plpgsql security invoker set search_path='' as $$
declare a public.ninja_member_attempts%rowtype;
begin
 if p_outcome is null or p_outcome not in ('verified','review','failed') then raise exception 'Invalid result.';end if;
 perform 1 from public.members where id=p_member and organization_id=p_org and status in ('active','approved') for update;
 if not found then raise exception 'Active member required.';end if;
 select * into a from public.ninja_member_attempts where id=p_attempt and organization_id=p_org and member_id=p_member and session_id=p_session for update;
 if not found then raise exception 'Check not found.';end if;
 if a.state=p_outcome then return a.state;end if;
 if a.state<>'pending' or a.expires_at<=now() or public.member_identity_current(p_org,p_member)
   or exists(select from public.member_identity_reviews where organization_id=p_org and member_id=p_member and state='pending')
 then raise exception 'This check is no longer current.';end if;
 update public.ninja_member_attempts set state=p_outcome where id=a.id;
 if p_outcome in ('verified','review') then
  insert into public.member_identity_reviews(organization_id,member_id,provider_session,method)
    values(p_org,p_member,p_session,case when p_outcome='verified' then 'ninja' else 'ninja_review' end);
 end if;
 return p_outcome;
end $$;

create function public.ninja_member_invalidate() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_table_name='members' then
  if row(new.organization_id,new.user_id,new.first_name,new.last_name,new.full_name,new.email,new.date_of_birth,new.phone,new.bank_account_name,new.bank_account_number,new.bank_code,new.bank_name,new.status)
    is not distinct from row(old.organization_id,old.user_id,old.first_name,old.last_name,old.full_name,old.email,old.date_of_birth,old.phone,old.bank_account_name,old.bank_account_number,old.bank_code,old.bank_name,old.status)
  then return new; end if;
  update public.ninja_member_attempts set state='invalidated' where member_id=old.id and organization_id=old.organization_id and state in ('pending','starting');
  if row(new.first_name,new.last_name) is distinct from row(old.first_name,old.last_name) then
   update public.member_identity_reviews set state='invalidated',invalidated_at=now() where member_id=old.id and organization_id=old.organization_id and state in ('verified','pending');
  end if;
 else
  update public.ninja_member_attempts set state='invalidated' where member_id=new.member_id and organization_id=new.organization_id and state in ('pending','starting');
 end if;
 return new;
end $$;
create trigger invalidate_ninja_profile after update of organization_id,user_id,first_name,last_name,full_name,email,date_of_birth,phone,bank_account_name,bank_account_number,bank_code,bank_name,status on public.members for each row execute function public.ninja_member_invalidate();
create trigger invalidate_ninja_alternative after insert on public.member_identity_reviews for each row execute function public.ninja_member_invalidate();
revoke all on function public.ninja_member_start(uuid,uuid,text),public.ninja_member_finish(uuid,uuid,uuid,text,text),public.ninja_member_invalidate() from public,anon,authenticated;
grant execute on function public.ninja_member_start(uuid,uuid,text),public.ninja_member_finish(uuid,uuid,uuid,text,text),public.ninja_member_invalidate() to service_role;
