-- New applications only. Preserve existing approvals, credentials and wallet activity.
create table public.member_contact_challenges(
 proof text primary key check(length(proof)=64), target text not null check(length(target)=64),
 stage text not null check(stage in ('email','sms_ready','sms','verified')),
 digest text, pin_id text, sent_at timestamptz not null default now(), expires_at timestamptz not null
);
create index member_contact_expiry on public.member_contact_challenges(expires_at);
alter table public.member_contact_challenges enable row level security;
revoke all on public.member_contact_challenges from public,anon,authenticated;
grant select,insert,update,delete on public.member_contact_challenges to service_role;
alter table public.member_deposit_accounts add column deposit_email text, add column validation_consent_at timestamptz;
create or replace function public.enrolment_status(p_org uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 with config as (
 select o.status in ('active','approved') and coalesce(o.approved_by::text,'') <> 'system_auto_trial'
    and (nullif(o.approved_by::text,'') is not null or (o.approved_at is not null and o.registration_type in ('cac_ltd','cac_bn') and o.subscription_status='active')) as approved,
    o.subscription_status in ('active','trial') and o.subscription_end_date>now() as subscribed,
    coalesce(p.managed_by_platform,false) as managed,
    coalesce(p.is_enabled and p.secret_key ~ '^sk_live_.+' and p.public_key ~ '^pk_live_.+',false) as paystack,
    coalesce(p.secret_key ~ '^sk_test_',false) as simulated,
    coalesce(p.member_accounts_enabled,false) as numbers,
    true as bvn,s.request_kind as request,
    exists(select from public.collection_connections c where c.organization_id=o.id and c.enabled and c.environment='live' and c.retired_at is null) as checkout
 from public.organizations o left join public.paystack_settings p on p.organization_id=o.id
 left join public.enrolment_settings s on s.organization_id=o.id where o.id=p_org
 ) select to_jsonb(config) || jsonb_build_object('ready',coalesce(approved and subscribed and not simulated and (paystack or (checkout and not managed)),false)) from config
$$;

create or replace function public.set_enrolment(p_org uuid,p_actor uuid,p_action text,p_value boolean)
returns boolean language plpgsql security invoker set search_path='' as $$
declare policy jsonb; actor_email text;
begin
 select email into actor_email from public.organization_admins where organization_id=p_org and user_id=p_actor and status='active' for share;
 if not found then return false;end if;
 perform 1 from public.organizations where id=p_org for update;
 policy:=public.enrolment_status(p_org);
 if (policy->>'approved')::boolean is not true then return false; end if;
 if policy->>'request' is null and
   ((p_action='own' and (policy->>'managed')::boolean) or
    (p_action='managed' and not (policy->>'managed')::boolean and not (policy->>'checkout')::boolean and not (policy->>'paystack')::boolean)) then
  insert into public.enrolment_settings(organization_id,request_kind,requested_by,requested_at) values(p_org,p_action,p_actor,now())
  on conflict(organization_id) do update set request_kind=p_action,requested_by=p_actor,requested_at=now();
 elsif p_action='cancel' and policy->>'request' is not null then
  update public.enrolment_settings set request_kind=null,requested_by=null,requested_at=null where organization_id=p_org;
 else return false;end if;
 insert into public.admin_access_events(organization_id,user_id,actor_email,actor_kind,event,outcome,details)
 values(p_org,p_actor,actor_email,'cooperative','enrolment.'||p_action,'success',jsonb_build_object('value',p_value));
 return true;
end $$;

create or replace function public.submit_verified_membership(p_org uuid, p_registration text,p_form jsonb,p_hash text,p_portrait text,p_proof text,p_document text,p_bvn text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare m public.members%rowtype; policy jsonb; key_id uuid;
begin
 perform 1 from public.organizations where id=p_org and member_registration_id=p_registration for update;
 if not found then raise exception 'Use a current invitation.'; end if;
 perform 1 from public.enrolment_settings where organization_id=p_org for share;
 policy:=public.enrolment_status(p_org);
 if (policy->>'ready')::boolean is not true then raise exception 'Live payments must be set up before enrolment.'; end if;
 if p_portrait is null or p_document is null or p_portrait=p_document
 or exists(select from unnest(array['firstName','lastName','email','phone','date_of_birth','address','occupation','employer','monthly_income','bank_account_number','bank_account_name','bank_name','bank_code','next_of_kin_name','next_of_kin_phone','next_of_kin_relationship']) field where nullif(trim(p_form->>field),'') is null)
 or (p_form->>'date_of_birth')::date>=current_date or p_hash is null
 or (p_form->>'bank_account_number') !~ '^[0-9]{10}$' or (p_form->>'monthly_income')::numeric<0 then raise exception 'Complete all membership information.';end if;
 if (policy->>'bvn')::boolean is distinct from (p_bvn is not null) or (p_bvn is not null and p_bvn !~ '^[0-9]{11}$') then raise exception 'Refresh the application to check the BVN requirement.';end if;
 delete from public.member_contact_challenges where proof=p_proof and expires_at>now() and stage='verified'
  and target=encode(sha256(convert_to(p_org::text||':'||lower(trim(p_form->>'email'))||':'||trim(p_form->>'phone'),'UTF8')),'hex');
 if not found then raise exception 'Verify both contact details again.';end if;
 insert into public.members(organization_id,first_name,last_name,full_name,email,phone,password_hash,password_changed,email_verified,phone_verified,phone_verified_at,status,join_date,
 date_of_birth,address,occupation,employer,monthly_income,bank_account_number,bank_account_name,bank_name,bank_code,next_of_kin_name,next_of_kin_phone,next_of_kin_relationship)
 values(p_org,p_form->>'firstName',p_form->>'lastName',concat_ws(' ',p_form->>'firstName',p_form->>'lastName'),lower(p_form->>'email'),p_form->>'phone',p_hash,true,true,true,now(),'pending',now(),
 (p_form->>'date_of_birth')::date,p_form->>'address',p_form->>'occupation',p_form->>'employer',(p_form->>'monthly_income')::numeric,p_form->>'bank_account_number',p_form->>'bank_account_name',p_form->>'bank_name',p_form->>'bank_code',p_form->>'next_of_kin_name',p_form->>'next_of_kin_phone',p_form->>'next_of_kin_relationship') returning * into m;
 if p_bvn is not null then key_id:=vault.create_secret(p_bvn);end if;
 insert into public.application_evidence(member_id,organization_id,portrait,selfie,document,bvn_key,bvn_consent_at)
 values(m.id,p_org,p_portrait,p_portrait,p_document,key_id,case when key_id is not null then now() end);
 return jsonb_build_object('id',m.id,'member_id',m.member_id,'email',m.email,'full_name',m.full_name,'auth_version',m.auth_version);
end $$;

create or replace function public.open_application(p_org uuid,p_actor uuid,p_member uuid,p_reveal boolean)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare m public.members%rowtype; a public.application_evidence%rowtype; number text;
begin
 perform 1 from public.organization_admins where user_id=p_actor and organization_id=p_org and status='active' for share;
 if not found then raise exception 'Owner required';end if;
 select * into m from public.members where id=p_member and organization_id=p_org for share;
 if not found or m.status not in ('pending','approved','active','suspended') then raise exception 'Member unavailable';end if;
 select * into a from public.application_evidence where member_id=p_member and organization_id=p_org for update;
 if not found then return null;end if;
 if p_reveal then
   if a.bvn_key is null then raise exception 'No BVN on file'; end if;
   select decrypted_secret into strict number from vault.decrypted_secrets where id=a.bvn_key;
 else
   update public.application_evidence set viewed_by=p_actor where member_id=p_member and m.status='pending';
 end if;
 insert into public.admin_access_events(organization_id,user_id,actor_email,actor_kind,event,outcome,details)
 select p_org,p_actor,email,'cooperative',case when p_reveal then 'member.bvn_viewed' else 'member.application_viewed' end,'success',jsonb_build_object('member_id',p_member)
 from public.organization_admins where user_id=p_actor and organization_id=p_org and status='active';
 if p_reveal then return jsonb_build_object('bvn',number);end if;
 return jsonb_build_object('portrait',a.portrait,'selfie',nullif(a.selfie,a.portrait),'document',a.document,'hasBvn',a.bvn_key is not null,'verified',m.email_verified,'phoneVerified',m.phone_verified,
 'details',jsonb_build_object('Full name',m.full_name,'Date of birth',m.date_of_birth,'Phone',m.phone,'Email',m.email,'Address',m.address,'Occupation',m.occupation,'Employer',m.employer,'Monthly income (NGN)',m.monthly_income,'Bank',m.bank_name,'Account name',m.bank_account_name,'Account number',m.bank_account_number,'Next of kin',m.next_of_kin_name,'Relationship',m.next_of_kin_relationship,'Next of kin phone',m.next_of_kin_phone));
end $$;
revoke execute on function public.submit_membership(uuid,text,jsonb,text,text,text,text,text) from public,anon,authenticated,service_role;
revoke all on function public.submit_verified_membership(uuid,text,jsonb,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.submit_verified_membership(uuid,text,jsonb,text,text,text,text,text) to service_role;

create or replace function public.reserve_member_deposit(p_org uuid,p_member uuid,p_key text,p_lease uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare a public.member_deposit_accounts%rowtype; m public.members%rowtype;
begin
 perform 1 from public.paystack_settings where organization_id=p_org and member_accounts_enabled and is_enabled
 and split_part(secret_key,'_',2)='live' and encode(sha256(convert_to(secret_key,'UTF8')),'hex')=p_key for update;
 if not found then raise exception 'Member accounts are unavailable. Refresh your wallet.';end if;
 select * into m from public.members where id=p_member and organization_id=p_org and status='active' for update;
 if not found or not public.member_identity_current(p_org,p_member)
 then raise exception 'Verify your membership identity first.';end if;
 if m.virtual_account_number is not null or m.paystack_account_number is not null
 then raise exception 'Ask support to reconcile your previous number first.';end if;
 if nullif(trim(m.first_name),'') is null or nullif(trim(m.last_name),'') is null or nullif(trim(m.phone),'') is null or nullif(trim(m.email),'') is null
 then raise exception 'Confirm your first and last names, phone and email with your cooperative.';end if;
 insert into public.member_deposit_accounts(organization_id,member_id,key_fingerprint) values(p_org,p_member,p_key)
 on conflict(organization_id,member_id) do nothing;
 select * into strict a from public.member_deposit_accounts where member_id=p_member and organization_id=p_org for update;
 if a.account_number is not null or a.lease_until>now() then raise exception 'Already requested. Refresh your wallet in a few minutes.';end if;
 if a.key_fingerprint<>p_key and a.customer_code is not null then raise exception 'Your cooperative must reconcile the previous merchant.';end if;
 update public.member_deposit_accounts set lease=p_lease,lease_until=now()+interval '5 minutes',key_fingerprint=p_key,consent_at=now()
 where id=a.id;
 return jsonb_build_object('id',a.id,'code',a.customer_code,'needs_validation',a.request_stage='validation','first_name',trim(m.first_name),'last_name',trim(m.last_name),'phone',trim(m.phone),'email',coalesce(a.deposit_email,lower(trim(m.email))));
end $$;

-- Only after a provider validation response and separate member consent.
-- A locked reservation protects against simultaneous disclosure and repeated retries.
create function public.member_bank_validation(p_org uuid,p_member uuid,p_lease uuid,p_code text,p_consent boolean)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare details jsonb;
begin
 if p_consent is not true or public.member_identity_current(p_org,p_member) is not true then return null; end if;
 update public.member_deposit_accounts set validation_consent_at=now()
 where organization_id=p_org and member_id=p_member and customer_code=p_code and account_number is null
 and request_stage='validation' and lease=p_lease and lease_until>now()
 and (validation_consent_at is null or validation_consent_at<now()-interval '24 hours');
 if not found then return null; end if;
 select jsonb_build_object('bvn',v.decrypted_secret,'account_number',m.bank_account_number,'bank_code',m.bank_code)
 into details from public.members m join public.application_evidence a on (a.member_id=m.id and a.organization_id=m.organization_id)
 join vault.decrypted_secrets v on v.id=a.bvn_key
 where m.id=p_member and m.organization_id=p_org and m.status='active' and a.bvn_consent_at is not null
 and v.decrypted_secret ~ '^[0-9]{11}$' and m.bank_account_number ~ '^[0-9]{10}$' and m.bank_code ~ '^[0-9]{2,9}$';
 if details is null then raise exception 'Bank details unavailable'; end if;
 return details;
end $$;
revoke all on function public.member_bank_validation(uuid,uuid,uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.member_bank_validation(uuid,uuid,uuid,text,boolean) to service_role;
