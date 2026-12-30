-- Apply after ninja_member_identity.sql and separate_receiving_modes.sql.
-- Keep the existing review lifecycle. Evidence is transient and never public.
alter table public.member_identity_reviews drop constraint member_identity_reviews_method_check,
  add constraint member_identity_reviews_method_check check(method in ('in_person','prembly','ninja','ninja_review','documents'));
create table public.identity_evidence(
 review_id uuid primary key references public.member_identity_reviews(id) on delete cascade,
 organization_id uuid not null references public.organizations(id) on delete cascade,
 birth_date date not null, viewed_by uuid,
 selfie text not null check(length(selfie) between 100 and 1500000),
 document text not null check(length(document) between 100 and 1500000),
 purge_at timestamptz not null default now()+interval '7 days',
 check(selfie<>document)
);
create index identity_evidence_expiry on public.identity_evidence(purge_at);
alter table public.identity_evidence enable row level security;
revoke all on public.identity_evidence from public,anon,authenticated,service_role;
grant select,insert,delete,update(viewed_by) on public.identity_evidence to service_role;

create function public.submit_remote_identity(p_org uuid,p_member uuid,p_birth date,p_selfie text,p_document text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare m public.members%rowtype; r uuid:=gen_random_uuid();
begin
 select * into m from public.members where organization_id=p_org and id=p_member and status in ('active','approved') for update;
 if not found then raise exception 'Sign in with an active membership.';end if;
 if p_birth is null or p_birth>=current_date or p_birth<date '1900-01-01' or (m.date_of_birth is not null and p_birth<>m.date_of_birth::date)
 then raise exception 'Check your date of birth against the membership register or contact your cooperative.';end if;
 if public.member_identity_current(p_org,p_member) then raise exception 'Identity already verified.';end if;
 update public.member_identity_reviews set state='invalidated',invalidated_at=now()
 where organization_id=p_org and member_id=p_member and state='pending' and
 (method in ('in_person','ninja_review','prembly') or (method='documents' and requested_at<=now()-interval '7 days'));
 if exists(select from public.member_identity_reviews where member_id=p_member and organization_id=p_org and state='pending')
 then raise exception 'Your request is already with your cooperative.';end if;
 insert into public.member_identity_reviews(id,organization_id,member_id,method,provider_session)
 values(r,p_org,p_member,'documents','documents-'||r::text);
 insert into public.identity_evidence(review_id,organization_id,birth_date,selfie,document)
 values(r,p_org,p_birth,p_selfie,p_document);
 return r;
end $$;

create function public.finish_remote_identity() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if old.state='pending' and new.state='verified' then
   if old.method not in ('ninja','documents') then raise exception 'Ask the member to submit photos for review.';end if;
   if old.method='documents' and not exists(select 1 from public.identity_evidence where review_id=old.id and organization_id=old.organization_id and viewed_by=new.reviewed_by and purge_at>now())
    then raise exception 'Open the current photos before confirming identity.';end if;
 end if;
 if old.method='documents' and new.state<>'pending' then
   delete from public.identity_evidence where review_id=old.id;
 end if;
 return new;
end $$;
create trigger finish_remote_identity before update of state on public.member_identity_reviews
 for each row execute function public.finish_remote_identity();
revoke all on function public.submit_remote_identity(uuid,uuid,date,text,text),public.finish_remote_identity() from public,anon,authenticated;
grant execute on function public.submit_remote_identity(uuid,uuid,date,text,text),public.finish_remote_identity() to service_role;

-- New member account requests are disabled until the owner configures live Paystack.
alter table public.paystack_settings add column member_accounts_enabled boolean not null default false;
create table public.member_deposit_accounts (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id),
 member_id uuid not null references public.members(id),
 key_fingerprint text not null,
 consent_at timestamptz not null default now(),
 lease uuid, lease_until timestamptz, customer_code text unique,
 provider_account_id text unique, account_number text unique, account_name text, bank_name text,
 unique(organization_id,member_id),
 check(account_number is null or (account_number ~ '^[0-9]{10}$' and customer_code is not null and provider_account_id is not null and bank_name is not null and account_name is not null))
);
alter table public.member_deposit_accounts enable row level security;
revoke all on public.member_deposit_accounts from public,anon,authenticated,service_role;
grant select,insert,update on public.member_deposit_accounts to service_role;

create function public.reserve_member_deposit(p_org uuid,p_member uuid,p_key text,p_lease uuid)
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
 return jsonb_build_object('id',a.id,'code',a.customer_code,'first_name',trim(m.first_name),'last_name',trim(m.last_name),'phone',trim(m.phone),'email',lower(trim(m.email)));
end $$;

create function public.protect_member_merchant() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if old.secret_key is distinct from new.secret_key or old.public_key is distinct from new.public_key then
   if exists(select from public.member_deposit_accounts where organization_id=old.organization_id and
     (customer_code is not null or lease_until>now()))
   then raise exception 'Reconcile dedicated member accounts before changing keys.';end if;
   new.member_accounts_enabled:=false;
 end if;
 return new;
end $$;
create trigger protect_member_merchant before update of public_key,secret_key on public.paystack_settings
for each row execute function public.protect_member_merchant();

-- Never assign a customer already bound to a shared number or to a legacy member.
create function public.exclusive_bank_customer() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.customer_code is null then return new;end if;
 perform pg_advisory_xact_lock(hashtextextended(new.customer_code,0));
 if tg_table_name='member_deposit_accounts' then
   if exists(select from public.cooperative_receiving_accounts where customer_code=new.customer_code)
      or exists(select from public.members where paystack_customer_code=new.customer_code)
   then raise exception 'Customer already in use';end if;
 elsif exists(select from public.member_deposit_accounts where customer_code=new.customer_code) then
   raise exception 'Customer already in use';
 end if;
 return new;
end $$;
create trigger exclusive_shared_customer before insert or update of customer_code on public.cooperative_receiving_accounts
 for each row execute function public.exclusive_bank_customer();
create trigger exclusive_member_customer before insert or update of customer_code on public.member_deposit_accounts
 for each row execute function public.exclusive_bank_customer();
revoke all on function public.reserve_member_deposit(uuid,uuid,text,uuid),public.protect_member_merchant(),public.exclusive_bank_customer() from public,anon,authenticated;
grant execute on function public.reserve_member_deposit(uuid,uuid,text,uuid),public.protect_member_merchant(),public.exclusive_bank_customer() to service_role;
