CREATE OR REPLACE FUNCTION public.log_loan_status_change()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO loan_status_history (
      loan_id,
      organization_id,
      old_status,
      new_status,
      changed_by_type,
      created_at
    ) VALUES (
      NEW.id,
      NEW.organization_id,
      OLD.status,
      NEW.status,
      'system',
      NOW()
    );
  END IF;

  RETURN NEW;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$function$
;
create trigger update_members_updated_at before update on public.members for each row execute function public.update_updated_at_column();
create trigger update_transactions_updated_at before update on public.transactions for each row execute function public.update_updated_at_column();
create trigger update_loans_updated_at before update on public.loans for each row execute function public.update_updated_at_column();
create trigger trigger_log_loan_status_change after update on public.loans for each row execute function public.log_loan_status_change();
