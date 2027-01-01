-- Apply after member_followup.sql. Do not migrate existing approvals or wallet balances.
create table public.enrolment_settings(
 organization_id uuid primary key references public.organizations on delete cascade,
 collect_bvn boolean not null default false,
 request_kind text check(request_kind in ('managed','own')),
 requested_by uuid, requested_at timestamptz
);
create table public.application_evidence(
 member_id uuid primary key references public.members on delete cascade,
 organization_id uuid not null references public.organizations on delete cascade,
 portrait text not null, selfie text, document text,
 submitted_at timestamptz not null default now(), viewed_by uuid,
 bvn_key uuid unique, bvn_consent_at timestamptz,
 check ((bvn_key is null)=(bvn_consent_at is null)),
 check (length(portrait) between 100 and 500000 and length(document) between 100 and 1500000 and length(selfie) between 100 and 1500000)
);
alter table public.enrolment_settings enable row level security;
alter table public.application_evidence enable row level security;
revoke all on public.enrolment_settings,public.application_evidence from public,anon,authenticated,service_role;
grant select,insert,update on public.enrolment_settings to service_role;
grant select,insert,update,delete on public.application_evidence to service_role;

-- Current subscription + administrative approval + enabled live provider.
create function public.enrolment_status(p_org uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 with config as (
 select o.status in ('active','approved') and coalesce(o.approved_by::text,'') <> 'system_auto_trial'
    and (nullif(o.approved_by::text,'') is not null or (o.approved_at is not null and o.registration_type in ('cac_ltd','cac_bn') and o.subscription_status='active')) as approved,
    o.subscription_status in ('active','trial') and o.subscription_end_date>now() as subscribed,
    coalesce(p.managed_by_platform,false) as managed,
    coalesce(p.is_enabled and p.secret_key ~ '^sk_live_.+' and p.public_key ~ '^pk_live_.+',false) as paystack,
    coalesce(p.secret_key ~ '^sk_test_',false) as simulated,
    coalesce(p.member_accounts_enabled,false) as numbers,
    coalesce(s.collect_bvn,false) as bvn,s.request_kind as request,
    exists(select from public.collection_connections c where c.organization_id=o.id and c.enabled and c.environment='live' and c.retired_at is null) as checkout
 from public.organizations o left join public.paystack_settings p on p.organization_id=o.id
 left join public.enrolment_settings s on s.organization_id=o.id where o.id=p_org
 ) select to_jsonb(config) || jsonb_build_object('ready',coalesce(approved and subscribed and not simulated and (paystack or (checkout and not managed)),false)) from config
$$;

create function public.submit_membership(p_org uuid, p_registration text,p_form jsonb,p_hash text,p_portrait text,p_selfie text,p_document text,p_bvn text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare m public.members%rowtype; policy jsonb; key_id uuid;
begin
 perform 1 from public.organizations where id=p_org and member_registration_id=p_registration for update;
 if not found then raise exception 'Use a current invitation.'; end if;
 perform 1 from public.enrolment_settings where organization_id=p_org for share;
 policy:=public.enrolment_status(p_org);
 if (policy->>'ready')::boolean is not true then raise exception 'Live payments must be set up before enrolment.'; end if;
 if p_portrait is null or p_selfie is null or p_document is null or p_selfie=p_document or p_portrait=p_document
 or exists(select from unnest(array['firstName','lastName','email','phone','date_of_birth','address','occupation','employer','monthly_income','bank_account_number','bank_account_name','bank_name','bank_code','next_of_kin_name','next_of_kin_phone','next_of_kin_relationship']) field where nullif(trim(p_form->>field),'') is null)
 or (p_form->>'date_of_birth')::date>=current_date or p_hash is null
 or (p_form->>'bank_account_number') !~ '^[0-9]{10}$' or (p_form->>'monthly_income')::numeric<0 then raise exception 'Complete all membership information.';end if;
 if (policy->>'bvn')::boolean is distinct from (p_bvn is not null) or (p_bvn is not null and p_bvn !~ '^[0-9]{11}$') then raise exception 'Refresh the application to check the BVN requirement.';end if;
 insert into public.members(organization_id,first_name,last_name,full_name,email,phone,password_hash,password_changed,email_verified,status,join_date,
 date_of_birth,address,occupation,employer,monthly_income,bank_account_number,bank_account_name,bank_name,bank_code,next_of_kin_name,next_of_kin_phone,next_of_kin_relationship)
 values(p_org,p_form->>'firstName',p_form->>'lastName',concat_ws(' ',p_form->>'firstName',p_form->>'lastName'),lower(p_form->>'email'),p_form->>'phone',p_hash,true,false,'pending',now(),
 (p_form->>'date_of_birth')::date,p_form->>'address',p_form->>'occupation',p_form->>'employer',(p_form->>'monthly_income')::numeric,p_form->>'bank_account_number',p_form->>'bank_account_name',p_form->>'bank_name',p_form->>'bank_code',p_form->>'next_of_kin_name',p_form->>'next_of_kin_phone',p_form->>'next_of_kin_relationship') returning * into m;
 if p_bvn is not null then key_id:=vault.create_secret(p_bvn);end if;
 insert into public.application_evidence(member_id,organization_id,portrait,selfie,document,bvn_key,bvn_consent_at)
 values(m.id,p_org,p_portrait,p_selfie,p_document,key_id,case when key_id is not null then now() end);
 return jsonb_build_object('id',m.id,'member_id',m.member_id,'email',m.email,'full_name',m.full_name,'auth_version',m.auth_version);
end $$;

-- A deferred check allows application and evidence to be inserted in one transaction.
create function public.require_application() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.status<>'pending' or (public.enrolment_status(new.organization_id)->>'ready')::boolean is not true or
 not exists(select from public.application_evidence where member_id=new.id and organization_id=new.organization_id and document is not null and selfie is not null)
 then raise exception 'Invite the member to complete an application first.'; end if;
 return null;
end $$;
create constraint trigger require_application after insert on public.members deferrable initially deferred for each row execute function public.require_application();

create function public.open_application(p_org uuid,p_actor uuid,p_member uuid,p_reveal boolean)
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
 return jsonb_build_object('portrait',a.portrait,'selfie',a.selfie,'document',a.document,'hasBvn',a.bvn_key is not null,'verified',m.email_verified,
 'details',jsonb_build_object('Full name',m.full_name,'Date of birth',m.date_of_birth,'Phone',m.phone,'Email',m.email,'Address',m.address,'Occupation',m.occupation,'Employer',m.employer,'Monthly income (NGN)',m.monthly_income,'Bank',m.bank_name,'Account name',m.bank_account_name,'Account number',m.bank_account_number,'Next of kin',m.next_of_kin_name,'Relationship',m.next_of_kin_relationship,'Next of kin phone',m.next_of_kin_phone));
end $$;

create function public.decide_membership(p_org uuid,p_actor uuid,p_member uuid,p_approve boolean,p_reason text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare m public.members%rowtype; a public.application_evidence%rowtype; r uuid:=gen_random_uuid(); owner_email text;
begin
 select email into owner_email from public.organization_admins where user_id=p_actor and organization_id=p_org and status='active' for share;
 if not found then return false; end if;
 select * into m from public.members where organization_id=p_org and id=p_member and status='pending' for update;
 if not found then return false;end if;
 select * into a from public.application_evidence where member_id=m.id and organization_id=p_org for update;
 if not found or a.viewed_by is distinct from p_actor or a.selfie is null or a.document is null then raise exception 'Open and review the complete application first.';end if;
 if p_approve then
   if not m.email_verified then raise exception 'The member must verify their email first.';end if;
   if (public.enrolment_status(p_org)->>'ready')::boolean is not true then raise exception 'Complete live payment setup first.';end if;
   update public.members set status='active',approved_at=now(),approved_by=p_actor,updated_at=now() where id=m.id;
   insert into public.member_wallets(organization_id,member_id,balance,total_deposits,total_withdrawals)
     select p_org,m.id,0,0,0 where not exists(select from public.member_wallets where member_id=m.id);
   insert into public.member_identity_reviews(id,organization_id,member_id,method,provider_session)
     values(r,p_org,m.id,'documents','documents-'||r::text);
   insert into public.identity_evidence(review_id,organization_id,birth_date,selfie,document,viewed_by)
     values(r,p_org,m.date_of_birth,a.selfie,a.document,p_actor);
   perform public.member_identity_action(p_org,p_actor,'owner','verify',r,null);
   update public.application_evidence set selfie=null,document=null where member_id=m.id;
 else
   if nullif(trim(p_reason),'') is null then raise exception 'Give a rejection reason.';end if;
   update public.members set status='rejected',updated_at=now() where id=m.id;
   delete from public.application_evidence where member_id=m.id;
 end if;
 insert into public.admin_access_events(organization_id,user_id,actor_email,actor_kind,event,outcome,details)
 values(p_org,p_actor,owner_email,'cooperative',case when p_approve then 'member.approved' else 'member.rejected' end,'success',jsonb_build_object('member_id',m.id,'reason',left(p_reason,400)));
 return true;
end $$;

create function public.clear_application_secret() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if old.bvn_key is not null then delete from vault.secrets where id=old.bvn_key;end if;
 return old;
end $$;
create trigger clear_application_secret after delete on public.application_evidence for each row execute function public.clear_application_secret();
revoke all on function public.enrolment_status(uuid),public.submit_membership(uuid,text,jsonb,text,text,text,text,text),public.require_application(),public.open_application(uuid,uuid,uuid,boolean),public.decide_membership(uuid,uuid,uuid,boolean,text),public.clear_application_secret() from public,anon,authenticated;
grant execute on function public.enrolment_status(uuid),public.submit_membership(uuid,text,jsonb,text,text,text,text,text),public.require_application(),public.open_application(uuid,uuid,uuid,boolean),public.decide_membership(uuid,uuid,uuid,boolean,text),public.clear_application_secret() to service_role;

-- Retire external verification entry points. Historical decisions and expiry dates remain intact.
revoke execute on function public.ninja_member_start(uuid,uuid,text),public.ninja_member_finish(uuid,uuid,uuid,text,text) from service_role;

-- A membership decision must be accompanied by a verified manual review.
create function public.require_manual_approval() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if not coalesce(new.email_verified,false) or not exists(
  select from public.application_evidence a join public.member_identity_reviews r using(organization_id,member_id)
  where a.member_id=new.id and a.organization_id=new.organization_id and a.viewed_by::text=new.approved_by::text
   and r.method='documents' and r.state='verified' and r.reviewed_by=a.viewed_by)
 then raise exception 'Complete the manual application review before approval.';end if;
 return null;
end $$;
create constraint trigger require_manual_approval after update on public.members deferrable initially deferred
 for each row when (old.status not in ('active','approved','suspended') and new.status in ('active','approved','suspended')) execute function public.require_manual_approval();

create function public.set_enrolment(p_org uuid,p_actor uuid,p_action text,p_value boolean)
returns boolean language plpgsql security invoker set search_path='' as $$
declare policy jsonb; actor_email text;
begin
 select email into actor_email from public.organization_admins where organization_id=p_org and user_id=p_actor and status='active' for share;
 if not found then return false;end if;
 perform 1 from public.organizations where id=p_org for update;
 policy:=public.enrolment_status(p_org);
 if (policy->>'approved')::boolean is not true then return false; end if;
 if p_action='bvn' and p_value is not null then
  insert into public.enrolment_settings(organization_id,collect_bvn) values(p_org,p_value)
  on conflict(organization_id) do update set collect_bvn=excluded.collect_bvn;
 elsif policy->>'request' is null and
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
revoke all on function public.require_manual_approval(),public.set_enrolment(uuid,uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.require_manual_approval(),public.set_enrolment(uuid,uuid,text,boolean) to service_role;

-- Preserve historic results, retire the external provider's callbacks and side effects.
drop trigger if exists invalidate_ninja_profile on public.members;
drop trigger if exists invalidate_ninja_alternative on public.member_identity_reviews;
drop function if exists public.ninja_member_invalidate();
drop function if exists public.ninja_member_start(uuid,uuid,text);
drop function if exists public.ninja_member_finish(uuid,uuid,uuid,text,text);
revoke all on public.ninja_member_attempts from public,anon,authenticated,service_role;
grant select on public.ninja_member_attempts to service_role; -- dependency checks on historical records
