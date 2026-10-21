-- Qualify trigger tables for secured RPCs and derive enrolment totals from contribution rows.
CREATE OR REPLACE FUNCTION public.check_enrollment_capacity()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  max_capacity INTEGER;
  current_count INTEGER;
BEGIN
  -- Get max participants for the program
  SELECT max_participants, current_participants
  INTO max_capacity, current_count
  FROM public.savings_programs
  WHERE id = NEW.program_id;

  -- Check if program has reached capacity
  IF max_capacity IS NOT NULL AND current_count >= max_capacity THEN
    RAISE EXCEPTION 'Program has reached maximum capacity of % participants', max_capacity;
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.enroll_cooperative_program(p_member uuid, p_org uuid, p_program uuid, p_amount numeric, p_target numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare p public.savings_programs%rowtype; w public.member_wallets%rowtype; e public.member_program_enrollments%rowtype; active_count integer;
begin
 if p_target is not null and (p_target<0 or p_target::text in ('NaN','Infinity','-Infinity')) then raise exception 'Invalid savings target';end if;
 if p_amount is null or p_amount<0 or p_amount::text in ('NaN','Infinity','-Infinity') or round(p_amount,2)<>p_amount then raise exception 'Invalid initial contribution';end if;
 perform 1 from public.members where id=p_member and organization_id=p_org and status in ('active','approved') for update;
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
 update public.savings_programs set current_participants=active_count+1,total_contributions_actual=(select coalesce(sum(sc.amount),0) from public.savings_contributions sc where sc.program_id=p_program and sc.status='completed'),updated_at=now() where id=p_program;
 return jsonb_build_object('success',true,'enrollment',row_to_json(e));
end $function$;

CREATE OR REPLACE FUNCTION public.update_program_contribution_totals()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
  -- Update the savings program's actual contributions
  UPDATE public.savings_programs
  SET total_contributions_actual = (
    SELECT COALESCE(SUM(sc.amount), 0)
    FROM public.savings_contributions sc
    WHERE sc.program_id = NEW.program_id
      AND sc.status = 'completed'
  )
  WHERE id = NEW.program_id;

  -- Update the member's enrollment totals
  UPDATE public.member_program_enrollments
  SET 
    total_contributed = (
      SELECT COALESCE(SUM(sc.amount), 0)
      FROM public.savings_contributions sc
      WHERE sc.enrollment_id = NEW.enrollment_id
        AND sc.status = 'completed'
    ),
    last_contribution_date = NEW.contribution_date,
    contribution_count = (
      SELECT COUNT(*)
      FROM public.savings_contributions sc
      WHERE sc.enrollment_id = NEW.enrollment_id
        AND sc.status = 'completed'
    )
  WHERE id = NEW.enrollment_id;

  RETURN NEW;
END;
$function$
;