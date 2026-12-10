begin;
create table public.business_offline_intake (
 organization_id uuid not null, id uuid not null, branch_id uuid not null,
 cashier uuid not null references auth.users(id), occurred_at timestamptz not null,
 received_at timestamptz not null default now(), payload jsonb not null,
 sale_id uuid, conflict text,
 primary key(organization_id,id),
 foreign key(organization_id,branch_id) references public.business_branches,
 foreign key(organization_id,sale_id) references public.business_sales
);
alter table public.business_offline_intake enable row level security;
revoke all on public.business_offline_intake from public,anon,authenticated;
grant all on public.business_offline_intake to service_role;

create function public.business_sync_cash(p_org uuid,p_actor uuid,p_branch uuid,p_id uuid,p_date timestamptz,p_items jsonb,p_amount numeric)
returns jsonb language plpgsql set search_path='' as $$
declare previous public.business_offline_intake; payload jsonb; failure text;
begin
 perform private.business_owner(p_org,p_actor);
 payload:=jsonb_build_object('items',p_items,'amount',p_amount);
 insert into public.business_offline_intake(organization_id,id,branch_id,cashier,occurred_at,payload)
 values(p_org,p_id,p_branch,p_actor,p_date,payload) on conflict do nothing;
 select * into strict previous from public.business_offline_intake where organization_id=p_org and id=p_id for update;
 if previous.cashier<>p_actor or previous.branch_id<>p_branch or previous.payload<>payload or previous.occurred_at<>p_date then
  return jsonb_build_object('error','Transaction ID already used');
 end if;
 if previous.sale_id is not null then return jsonb_build_object('id',previous.sale_id); end if;
 begin
  perform public.business_checkout(p_org,p_actor,p_branch,p_id,p_items,jsonb_build_array(jsonb_build_object('method','cash','amount',p_amount,'reference','')));
 exception when raise_exception then failure:=sqlerrm;
 when no_data_found then failure:='Branch or product is no longer available';
 when integrity_constraint_violation or data_exception then failure:='Item or payment details require review';
 end;
 update public.business_offline_intake set sale_id=case when failure is null then p_id end,conflict=failure
 where organization_id=p_org and id=p_id;
 if failure is null then return jsonb_build_object('id',p_id); end if;
 return jsonb_build_object('error',failure);
end $$;
revoke all on function public.business_sync_cash(uuid,uuid,uuid,uuid,timestamptz,jsonb,numeric) from public,anon,authenticated;
grant execute on function public.business_sync_cash(uuid,uuid,uuid,uuid,timestamptz,jsonb,numeric) to service_role;
commit;
