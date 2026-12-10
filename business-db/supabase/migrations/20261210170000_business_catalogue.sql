begin;
alter table public.business_products add column family text not null default '',
 add column variation text not null default '',add column minimum integer not null default 0 check(minimum>=0);
create function public.business_catalogue(p_org uuid,p_actor uuid,p_id uuid,p_action text,p_data jsonb)
returns void language plpgsql set search_path='' as $$
declare prior public.business_commands; item uuid; source uuid; dest uuid; qty integer; unit_cost numeric;
begin
 perform private.business_owner(p_org,p_actor);
 select * into prior from public.business_commands where organization_id=p_org and id=p_id;
 if found then
 if prior.actor<>p_actor or prior.action<>p_action or prior.payload<>p_data then raise exception 'Submission ID already used'; end if;
 return;
 end if;
 insert into public.business_commands(organization_id,id,actor,action,payload) values(p_org,p_id,p_actor,p_action,p_data);
 item:=(p_data->>'product')::uuid;
 if not exists(select from public.business_products where organization_id=p_org and id=item and not archived) then raise exception 'Active product required';end if;
 case p_action
 when 'edit' then
 update public.business_products set name=p_data->>'name',sku=p_data->>'sku',barcode=nullif(p_data->>'barcode',''),
 category=p_data->>'category',price=(p_data->>'price')::numeric,family=p_data->>'family',variation=p_data->>'variation',minimum=(p_data->>'minimum')::int
 where organization_id=p_org and id=item;
 when 'archive' then
 if exists(select from public.business_stock where organization_id=p_org and product_id=item and quantity>0) then raise exception 'Reconcile remaining stock before archiving';end if;
 update public.business_products set archived=true where organization_id=p_org and id=item;
 when 'transfer' then
 source:=(p_data->>'source')::uuid;dest:=(p_data->>'dest')::uuid;qty:=(p_data->>'quantity')::int;
 if source=dest or qty<=0 then raise exception 'Select different branches and a positive quantity';end if;
 update public.business_stock set quantity=quantity-qty where organization_id=p_org and branch_id=source and product_id=item and quantity>=qty returning average_cost into unit_cost;
 if not found then raise exception 'Insufficient source stock';end if;
 insert into public.business_stock(organization_id,branch_id,product_id,quantity,average_cost) values(p_org,dest,item,qty,unit_cost)
 on conflict(organization_id,branch_id,product_id) do update set
 average_cost=case when business_stock.quantity=0 then unit_cost else (business_stock.quantity*business_stock.average_cost+qty*unit_cost)/(business_stock.quantity+qty) end,
 quantity=business_stock.quantity+qty;
 insert into public.business_movements(organization_id,branch_id,product_id,delta,reason,actor)
 values(p_org,source,item,-qty,'Transfer '||p_id,p_actor),(p_org,dest,item,qty,'Transfer '||p_id,p_actor);
 else raise exception 'Unknown catalogue action';
 end case;
end $$;
revoke all on function public.business_catalogue(uuid,uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.business_catalogue(uuid,uuid,uuid,text,jsonb) to service_role;
commit;
