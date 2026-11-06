do $$
declare org_a uuid := gen_random_uuid(); org_b uuid := gen_random_uuid(); member_a uuid := gen_random_uuid();
  actor uuid := gen_random_uuid(); loan_a uuid := gen_random_uuid(); request_a uuid := gen_random_uuid();
  result jsonb; repeated jsonb; b numeric;
begin
  insert into auth.users(id,email) values(actor,'trustcoop-security-test@example.invalid');
  insert into public.organizations(id,name,email,cooperative_id,slug,status,subscription_plan,subscription_status)
    values(org_a,'Security Test A','a@example.invalid','TEST-'||org_a::text,'test-'||org_a::text,'active','trial','trial'),
          (org_b,'Security Test B','b@example.invalid','TEST-'||org_b::text,'test-'||org_b::text,'active','trial','trial');
  insert into public.organization_admins(organization_id,user_id,email,full_name,status) values(org_a,actor,'trustcoop-security-test@example.invalid','Test administrator','active');
  insert into public.members(id,organization_id,member_id,email,full_name,status,email_verified)
    values(member_a,org_a,'TEST-'||member_a::text,'member@example.invalid','Test member','active',false);
  insert into public.auth_action_tokens(token_hash,member_id,email,purpose,expires_at) values
    ('verify-test',member_a,'member@example.invalid','verify',now()+interval '1 hour'),
    ('expired-test',member_a,'member@example.invalid','verify',now()-interval '1 minute'),
    ('reset-test',member_a,'member@example.invalid','reset',now()+interval '1 hour');
  if public.consume_member_auth_action('expired-test','verify') then raise exception 'Expired token accepted'; end if;
  if public.consume_member_auth_action('verify-test','reset','$2b$12$invalid') then raise exception 'Wrong-purpose token accepted'; end if;
  if not public.consume_member_auth_action('verify-test','verify') then raise exception 'Valid verification rejected'; end if;
  if public.consume_member_auth_action('verify-test','verify') then raise exception 'Reused verification accepted'; end if;
  if not (select email_verified from public.members where id=member_a) then raise exception 'Email not verified'; end if;
  if not public.consume_member_auth_action('reset-test','reset','$2b$12$testonlynotarealpasswordhash') then raise exception 'Valid reset rejected'; end if;
  if public.consume_member_auth_action('reset-test','reset','$2b$12$testonlynotarealpasswordhash') then raise exception 'Reused reset accepted'; end if;
  if not (select email_verified and password_changed and status='active' from public.members where id=member_a) then raise exception 'Account setup must preserve approved membership and finish email/password setup'; end if;
  if (select auth_version from public.members where id=member_a) <> 1 then raise exception 'Session version not incremented'; end if;
  if not public.take_auth_rate_limit('trustcoop-security-test',2) or not public.take_auth_rate_limit('trustcoop-security-test',2) or public.take_auth_rate_limit('trustcoop-security-test',2) then raise exception 'Rate limit failed'; end if;
  if has_table_privilege('anon','public.members','SELECT') then raise exception 'Anonymous member access remains'; end if;
  if has_table_privilege('authenticated','public.auth_action_tokens','SELECT') then raise exception 'Action tokens accessible'; end if;
  if has_function_privilege('authenticated','public.consume_member_auth_action(text,text,text)','EXECUTE') then raise exception 'Action RPC exposed'; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated','aal','aal1')::text,true);
  if not private.can_manage_organization(org_a) or private.can_manage_organization(org_b) then raise exception 'Tenant isolation failed'; end if;
  if private.is_platform_admin() then raise exception 'Tenant admin has platform access'; end if;
  insert into public.member_wallets(member_id,organization_id,balance) values(member_a,org_a,1000);
  insert into public.cooperative_wallets(organization_id,balance) values(org_a,0);
  insert into public.loans(id,organization_id,member_id,loan_amount,interest_rate,duration_months,total_amount,monthly_payment,balance,status,application_date)
    values(loan_a,org_a,member_a,600,0,1,600,600,600,'active',now());
  result := public.repay_member_loan(member_a,org_a,loan_a,200,request_a);
  repeated := public.repay_member_loan(member_a,org_a,loan_a,200,request_a);
  if result <> repeated then raise exception 'Idempotent response changed'; end if;
  if (select balance from public.member_wallets where member_id=member_a) <> 800 then raise exception 'Member wallet debited twice'; end if;
  if (select balance from public.cooperative_wallets where organization_id=org_a) <> 200 then raise exception 'Cooperative wallet not credited exactly once'; end if;
  if (select balance from public.loans where id=loan_a) <> 400 then raise exception 'Loan balance incorrect'; end if;
  if (select count(*) from public.repayments where loan_id=loan_a) <> 1 then raise exception 'Duplicate repayment'; end if;
  begin
    perform public.repay_member_loan(member_a,org_b,loan_a,100,gen_random_uuid());
    raise exception 'Cross-tenant repayment accepted';
  exception when others then if sqlerrm='Cross-tenant repayment accepted' then raise; end if; end;
  begin
    perform public.repay_member_loan(member_a,org_a,loan_a,900,gen_random_uuid());
    raise exception 'Overpayment accepted';
  exception when others then if sqlerrm='Overpayment accepted' then raise; end if; end;
  if (select balance from public.member_wallets where member_id=member_a) <> 800 then raise exception 'Failed repayment changed wallet'; end if;
end $$;
select 'auth actions, expiry, reuse, throttling, tenant helper, idempotency, wallet/loan consistency, rejected-payment rollback: PASS' as test_result;
