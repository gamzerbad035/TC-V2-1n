-- No change to historical identities, balances or provider assignments.
alter table public.member_deposit_accounts
 add column request_stage text check (request_stage in ('customer','ownership','list','issue','validation','confirm','save')),
 add column result_at timestamptz;

create function public.member_pending_deposits(p_org uuid,p_member uuid,p_wallet uuid)
returns numeric language sql stable security invoker set search_path='' as $$
 select coalesce(sum(amount),0) from public.transactions
 where organization_id=p_org and member_id=p_member and wallet_id=p_wallet
 and transaction_type='deposit' and status='pending'
$$;

-- Lock the member and write the reason in the same transaction.
create function public.change_member_access(p_org uuid,p_member uuid,p_actor uuid,p_action text,p_reason text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare prior text; approved timestamptz; owner_email text;
begin
 if p_action is null or p_action not in ('suspend','reactivate') or
   coalesce(length(trim(p_reason)),0) not between 5 and 400 then return false; end if;
 select email into owner_email from public.organization_admins
 where organization_id=p_org and user_id=p_actor and status='active' for share;
 if not found then return false; end if;
 select status,approved_at into prior,approved from public.members
 where id=p_member and organization_id=p_org for update;
 if not found or (p_action='suspend' and prior not in ('active','approved'))
 or (p_action='reactivate' and (prior <> 'suspended' or (approved is null and not exists (
    select 1 from public.admin_access_events where organization_id=p_org and event='member.suspend'
      and details->>'member_id'=p_member::text and details->>'previous' in ('active','approved')
      and outcome='success')))) then return false; end if;
 update public.members set status=case when p_action='suspend' then 'suspended' else 'active' end,
  auth_version=coalesce(auth_version,0)+1,updated_at=now()
 where organization_id=p_org and id=p_member;
 insert into public.admin_access_events(user_id,actor_email,actor_kind,organization_id,event,outcome,details)
 values(p_actor,owner_email,'cooperative',p_org,'member.'||p_action,'success',
    jsonb_build_object('member_id',p_member,'previous',prior,'reason',trim(p_reason)));
 return true;
end $$;
revoke all on function public.change_member_access(uuid,uuid,uuid,text,text),public.member_pending_deposits(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.change_member_access(uuid,uuid,uuid,text,text),public.member_pending_deposits(uuid,uuid,uuid) to service_role;

-- Pin name resolution on existing invoker routines. Older installations
-- may not include every routine. Preserve the trigger and its owner.
do $hardening$
declare signature text;
begin
 foreach signature in array array[
   'public.update_subscription_tier()',
   'public.update_savings_updated_at()',
   'public.update_contribution_requests_updated_at()',
   'public.update_super_admin_updated_at()',
   'public.auto_approve_trial_organizations()',
   'public.log_super_admin_action(uuid,text,text,uuid,jsonb,text)',
   'public.create_super_admin_from_auth_user(text,text,text,text)',
   'public.get_super_admin_by_email(text)',
   'public.update_updated_at_column()'
 ] loop
   if to_regprocedure(signature) is not null then
     execute format('alter function %s set search_path = pg_catalog, public, pg_temp', signature);
   end if;
 end loop;
 if to_regprocedure('public.rls_auto_enable()') is not null then
   revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
 end if;
end $hardening$;
