begin;
create table public.business_commands(
 organization_id uuid not null references public.business_entitlements, id uuid not null,
 actor uuid not null references auth.users(id), action text not null,payload jsonb not null,
 created_at timestamptz not null default now(),primary key(organization_id,id)
);
alter table public.business_commands enable row level security;
revoke all on public.business_commands from public,anon,authenticated;
grant all on public.business_commands to service_role;
create function public.business_command(p_org uuid,p_actor uuid,p_id uuid,p_action text,p_data jsonb)
returns void language plpgsql set search_path='' as $$
declare prior public.business_commands;
begin
 perform private.business_owner(p_org,p_actor);
 select * into prior from public.business_commands where organization_id=p_org and id=p_id;
 if found then
 if prior.actor<>p_actor or prior.action<>p_action or prior.payload<>p_data then raise exception 'Submission ID already used'; end if;
 return;
 end if;
 insert into public.business_commands(organization_id,id,actor,action,payload) values(p_org,p_id,p_actor,p_action,p_data);
 case
 when p_action in ('order','receive','expense','contact') then perform public.business_operate(p_org,p_actor,p_action,p_data);
 when p_action='refund' then perform public.business_refund(p_org,p_actor,p_id,(p_data->>'sale')::uuid,(p_data->>'product')::uuid,(p_data->>'quantity')::integer,p_data ? 'restock',p_data->>'method',p_data->>'reason');
 else perform public.business_configure(p_org,p_actor,p_action,p_data);
 end case;
end $$;
create function public.business_summary(p_org uuid,p_actor uuid,p_start date,p_end date,p_branch uuid default null)
returns jsonb language plpgsql set search_path='' as $$
declare sales numeric; returned numeric; expenses numeric; cost numeric; recovered numeric; count_sales int; missing int; missing_returns int;
 from_time timestamptz:=p_start::timestamp at time zone 'Africa/Lagos';until_time timestamptz:=(p_end+1)::timestamp at time zone 'Africa/Lagos';
begin
 perform private.business_owner(p_org,p_actor);
 if p_end<p_start then raise exception 'Invalid date range'; end if;
 select coalesce(sum(total),0),count(*) into sales,count_sales from public.business_sales where organization_id=p_org and (p_branch is null or branch_id=p_branch) and created_at>=from_time and created_at<until_time;
 select coalesce(sum(i.unit_cost*i.quantity),0),count(*) filter(where i.unit_cost is null) into cost,missing
 from public.business_sale_items i join public.business_sales s using(organization_id)
 where i.organization_id=p_org and i.sale_id=s.id and (p_branch is null or s.branch_id=p_branch) and s.created_at>=from_time and s.created_at<until_time;
 select coalesce(sum(r.amount),0),coalesce(sum(case when r.restock then r.quantity*i.unit_cost else 0 end),0),count(*) filter(where r.restock and i.unit_cost is null)
 into returned,recovered,missing_returns from public.business_refunds r join public.business_sale_items i using(organization_id,sale_id,product_id)
 join public.business_sales s on s.organization_id=r.organization_id and s.id=r.sale_id
 where r.organization_id=p_org and (p_branch is null or s.branch_id=p_branch) and r.created_at>=from_time and r.created_at<until_time;
 select coalesce(sum(amount),0) into expenses from public.business_expenses where organization_id=p_org and (p_branch is null or branch_id=p_branch) and incurred between p_start and p_end;
 if missing+missing_returns>0 then cost:=null; else cost:=round(cost-recovered,2);end if;
 return jsonb_build_object('sales',sales,'refunds',returned,'revenue',sales-returned,'transactions',count_sales,'cost',cost,'gross',sales-returned-cost,'expenses',expenses,'net',sales-returned-cost-expenses);
end $$;
revoke all on function public.business_command(uuid,uuid,uuid,text,jsonb),public.business_summary(uuid,uuid,date,date,uuid) from public,anon,authenticated;
grant execute on function public.business_command(uuid,uuid,uuid,text,jsonb),public.business_summary(uuid,uuid,date,date,uuid) to service_role;
commit;
