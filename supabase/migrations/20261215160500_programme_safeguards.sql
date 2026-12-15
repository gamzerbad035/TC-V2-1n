-- The wallet service locks the programme before enrolling. Preserve agreed terms after that point.
create function public.guard_programme_terms() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if row(new.program_type,new.minimum_contribution,new.maximum_contribution,new.contribution_frequency,new.maturity_date,new.lock_in_period_days,new.auto_deduct_enabled,new.interest_rate,new.interest_period,new.interest_calculation_method)
 is distinct from row(old.program_type,old.minimum_contribution,old.maximum_contribution,old.contribution_frequency,old.maturity_date,old.lock_in_period_days,old.auto_deduct_enabled,old.interest_rate,old.interest_period,old.interest_calculation_method)
 and exists(select 1 from public.member_program_enrollments where program_id=old.id and organization_id=old.organization_id) then
 raise exception 'Members have joined under these terms. Create a new programme to change contribution or release rules.';
 end if;
 return new;
end $$;
create trigger preserve_member_terms before update of program_type,minimum_contribution,maximum_contribution,contribution_frequency,maturity_date,lock_in_period_days,auto_deduct_enabled,interest_rate,interest_period,interest_calculation_method on public.savings_programs for each row execute function public.guard_programme_terms();
-- Verify the same dates at request time as the wallet checks at settlement.
create function public.guard_programme_release() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.request_type='withdrawal' and exists(
 select 1 from public.member_program_enrollments e join public.savings_programs p on e.program_id=p.id and e.organization_id=p.organization_id
 where e.id=new.enrollment_id and e.organization_id=new.organization_id and e.member_id=new.member_id
 and (e.maturity_date>(now() at time zone 'Africa/Lagos')::date or (p.lock_in_period_days>0 and e.enrollment_date+make_interval(days=>p.lock_in_period_days)>now()))) then
 raise exception 'These savings are still locked. Check the release date in My savings.';
 end if;
 return new;
end $$;
create trigger check_programme_release before insert on public.savings_contribution_requests for each row execute function public.guard_programme_release();
revoke execute on function public.guard_programme_terms(),public.guard_programme_release() from public,anon,authenticated;
grant execute on function public.guard_programme_terms(),public.guard_programme_release() to service_role;

-- A small final top-up is valid, but the first deposit must meet the minimum.
create function public.guard_personal_programme_target() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.target_amount is not null and exists (
  select 1 from public.savings_programs p where p.id=new.program_id and p.organization_id=new.organization_id
  and new.target_amount<p.minimum_contribution
 ) then raise exception 'The personal target must cover the minimum first contribution.';
 end if;
 return new;
end $$;
create trigger check_personal_programme_target before insert on public.member_program_enrollments for each row execute function public.guard_personal_programme_target();
revoke execute on function public.guard_personal_programme_target() from public,anon,authenticated;
grant execute on function public.guard_personal_programme_target() to service_role;
