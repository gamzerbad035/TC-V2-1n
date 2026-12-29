CREATE OR REPLACE FUNCTION public.generate_member_registration_id()
 RETURNS trigger
 LANGUAGE plpgsql SET search_path = ''
AS $function$
DECLARE
  new_reg_id VARCHAR(20);
  attempts INT := 0;
BEGIN
  IF NEW.member_registration_id IS NULL THEN
    LOOP
      new_reg_id := 'REG' || LPAD(FLOOR(RANDOM() * 999999)::TEXT, 6, '0');
      -- Check if this ID already exists
      IF NOT EXISTS (SELECT 1 FROM public.organizations WHERE member_registration_id = new_reg_id) THEN
        NEW.member_registration_id := new_reg_id;
        EXIT;
      END IF;
      attempts := attempts + 1;
      IF attempts > 100 THEN
        RAISE EXCEPTION 'Could not generate unique member_registration_id';
      END IF;
    END LOOP;
  END IF;
  RETURN NEW;
END;
$function$;
revoke all on function public.generate_member_registration_id() from public,anon,authenticated;
grant execute on function public.generate_member_registration_id() to service_role;

alter table public.console_settings
 add column if not exists countdown_enabled boolean not null default true,
 add column if not exists maintenance_enabled boolean not null default false;

-- A stale checkout can be superseded only once, even across browser sessions.
alter table public.cooperative_subscription_invoices add column replaces_invoice_id uuid;
create unique index registration_invoice_replacement on public.cooperative_subscription_invoices(replaces_invoice_id)
 where replaces_invoice_id is not null;

create table public.cooperative_registration_drafts (
 email text primary key check(email=lower(email)),
 stage smallint not null check(stage between 1 and 5),
 snapshot jsonb not null check(jsonb_typeof(snapshot)='object' and octet_length(snapshot::text)<=4096),
 updated_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '14 days'
);
create index registration_drafts_expiry on public.cooperative_registration_drafts(expires_at);
create table public.cooperative_plan_adjustments (
 id uuid primary key, organization_id uuid not null references public.organizations(id) on delete restrict,
 actor uuid not null, old_plan text not null, new_plan text not null, ends_at timestamptz not null,
 reason text not null check(char_length(trim(reason)) between 8 and 500),
 created_at timestamptz not null default now(), notified_at timestamptz
);
create index plan_adjustments_org on public.cooperative_plan_adjustments(organization_id,created_at desc);
alter table public.cooperative_registration_drafts enable row level security;
alter table public.cooperative_plan_adjustments enable row level security;
revoke all on public.cooperative_registration_drafts,public.cooperative_plan_adjustments from public,anon,authenticated;
grant select,insert,update,delete on public.cooperative_registration_drafts to service_role;
grant select,insert,update on public.cooperative_plan_adjustments to service_role;

create or replace function public.adjust_cooperative_plan(
 p_id uuid,p_actor uuid,p_org uuid,p_code text,p_old text,p_end timestamptz,p_new text,p_reason text
) returns uuid language plpgsql security invoker set search_path='' as $$
declare
 o public.organizations%rowtype;
 prior public.cooperative_plan_adjustments%rowtype;
 members_used bigint; seats bigint; tier text;
begin
 if not exists(select 1 from public.super_admins where user_id=p_actor and status='active' and role='super_admin') then
   raise exception 'Administrator required';
 end if;
 select * into o from public.organizations where id=p_org for update;
 if not found or o.cooperative_id is distinct from p_code or p_code is null then raise exception 'Check the cooperative ID'; end if;
 select * into prior from public.cooperative_plan_adjustments where id=p_id;
 if found then
   if row(prior.organization_id,prior.actor,prior.old_plan,prior.new_plan,prior.ends_at,prior.reason)
     is distinct from row(p_org,p_actor,p_old,p_new,p_end,trim(p_reason)) then raise exception 'Request conflict'; end if;
   return prior.id;
 end if;
 if o.status is null or o.status not in ('active','approved') or o.subscription_status is distinct from 'active'
   or p_end is null or p_end<=now() or o.subscription_end_date is distinct from p_end
   or o.subscription_plan is distinct from p_old or o.scheduled_subscription_plan is not null
   or coalesce(p_old,'') !~ '^(basic|standard|premium)_(annual|monthly)$'
   or coalesce(p_new,'') !~ '^(basic|standard|premium)_(annual|monthly)$'
   or p_old=p_new or split_part(p_old,'_',2)<>split_part(p_new,'_',2) then
    raise exception 'Refresh and select an active paid term without a scheduled change';
 end if;
 if not exists(select from public.organization_admins where organization_id=p_org and is_primary and status='active' and email is not null) then
   raise exception 'An active primary administrator is required';
 end if;
 if exists(select from public.cooperative_subscription_invoices where organization_id=p_org and mode='live'
    and (status='review_required' or (status in ('draft','pending') and (expires_at is null or expires_at>now())))) then
   raise exception 'Resolve the open payment first';
 end if;
 tier:=split_part(p_new,'_',1);
 select total_members into members_used from public.cooperative_member_usage(p_org);
 with owners as (select distinct user_id from public.organization_admins where organization_id=p_org and status='active')
 select (select count(*) from owners)+count(*) into seats from public.cooperative_users s
 where s.organization_id=p_org and not coalesce(s.is_primary_admin,false)
 and coalesce(s.permissions->>'retired','false')<>'true' and not exists(select from owners where user_id=s.user_id);
 if (tier='basic' and (members_used>100 or seats>1)) or (tier='standard' and (members_used>500 or seats>5)) then
   raise exception 'Member or staff capacity exceeds the selected plan';
 end if;
 insert into public.cooperative_plan_adjustments(id,organization_id,actor,old_plan,new_plan,ends_at,reason)
 values(p_id,p_org,p_actor,p_old,p_new,p_end,trim(p_reason));
 update public.organizations set subscription_plan=p_new,updated_at=now() where id=p_org;
 insert into public.admin_access_events(user_id,organization_id,actor_kind,event,outcome,details)
 values(p_actor,p_org,'platform','subscription.adjusted','success',jsonb_build_object('request',p_id,'old_plan',p_old,'new_plan',p_new,'term_end',p_end,'reason',trim(p_reason)));
 return p_id;
end $$;
revoke all on function public.adjust_cooperative_plan(uuid,uuid,uuid,text,text,timestamptz,text,text) from public,anon,authenticated;
grant execute on function public.adjust_cooperative_plan(uuid,uuid,uuid,text,text,timestamptz,text,text) to service_role;
