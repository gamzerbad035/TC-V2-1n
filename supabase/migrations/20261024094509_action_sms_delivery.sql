-- Private delivery claims, not financial entries. No existing rows or balances change.
create table public.activity_sms_deliveries (
  event_key text primary key,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  member_id uuid references public.members(id) on delete cascade,
  event text not null,
  message text not null,
  status text not null default 'sending' check(status in ('sending','sent','failed')),
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
alter table public.activity_sms_deliveries enable row level security;
revoke all on public.activity_sms_deliveries from public, anon, authenticated;
grant all on public.activity_sms_deliveries to service_role;
create index activity_sms_org_created_idx on public.activity_sms_deliveries(organization_id, created_at);
create index activity_sms_member_idx on public.activity_sms_deliveries(member_id);
create function public.claim_activity_sms(p_org uuid, p_member uuid, p_key text, p_event text, p_message text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare o public.organizations%rowtype; phone text; claimed text; hits integer;
begin
  if length(p_key)>240 or length(p_message)>1000 or length(p_event)>80 then return null; end if;
  select * into o from public.organizations where id=p_org for update;
  if not found or o.status not in ('active','approved') or o.sms_alerts_enabled is false
    or o.subscription_status not in ('active','trial') or o.subscription_end_date is null
    or o.subscription_end_date<=now()
    or o.subscription_plan not in ('standard_monthly','standard_annual','premium_monthly','premium_annual') then return null;end if;
  if p_member is not null then
    select m.phone into phone from public.members m where m.id=p_member and m.organization_id=p_org
      and m.status in ('active','approved','pending');
  else phone:=coalesce(nullif(o.notification_phone,''),o.phone);end if;
  if phone is null or length(regexp_replace(phone,'[^0-9]','','g')) not between 10 and 15 then return null;end if;
  if o.subscription_plan in ('standard_monthly','standard_annual') then
    select count(*) into hits from public.activity_sms_deliveries where organization_id=p_org
      and created_at>=date_trunc('month',now() at time zone 'Africa/Lagos') at time zone 'Africa/Lagos';
    if hits>=500 then return null;end if;
  end if;
  insert into public.activity_sms_deliveries(event_key,organization_id,member_id,event,message)
    values(p_key,p_org,p_member,p_event,p_message) on conflict do nothing returning event_key into claimed;
  if claimed is null then return null;end if;
  return jsonb_build_object('phone',phone);
end $$;
revoke all on function public.claim_activity_sms(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.claim_activity_sms(uuid,uuid,text,text,text) to service_role;
