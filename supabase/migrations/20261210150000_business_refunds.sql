begin;
create table public.business_refunds(
 organization_id uuid not null, id uuid not null, sale_id uuid not null, product_id uuid not null,
 quantity integer not null check(quantity>0), amount numeric(15,2) not null check(amount>=0), restock boolean not null,
 reason text not null check(length(trim(reason))>0),method text not null check(method in ('cash','transfer','card')),
 actor uuid not null references auth.users(id),created_at timestamptz not null default now(),
 primary key(organization_id,id),foreign key(organization_id,sale_id,product_id) references public.business_sale_items
);
create index business_refund_item on public.business_refunds(organization_id,sale_id,product_id);
alter table public.business_refunds enable row level security;
revoke all on public.business_refunds from public,authenticated,anon;
grant all on public.business_refunds to service_role;
create function public.business_refund(p_org uuid,p_actor uuid,p_id uuid,p_sale uuid,p_item uuid,p_qty integer,p_restock boolean,p_method text,p_reason text)
returns uuid language plpgsql set search_path='' as $$
declare item public.business_sale_items; sale public.business_sales; prior public.business_refunds;
begin
 perform private.business_owner(p_org,p_actor);
 select * into prior from public.business_refunds where organization_id=p_org and id=p_id;
 if found then
 if row(prior.actor,prior.sale_id,prior.product_id,prior.quantity,prior.restock,prior.method,prior.reason) is distinct from row(p_actor,p_sale,p_item,p_qty,p_restock,p_method,p_reason) then raise exception 'Refund ID already used'; end if;
 return p_id;
 end if;
 select * into strict sale from public.business_sales where organization_id=p_org and id=p_sale;
 select * into strict item from public.business_sale_items where organization_id=p_org and sale_id=p_sale and product_id=p_item;
 if p_qty<=0 or p_qty+(select coalesce(sum(quantity),0) from public.business_refunds where organization_id=p_org and sale_id=p_sale and product_id=p_item)>item.quantity then raise exception 'Refund exceeds remaining quantity'; end if;
 insert into public.business_refunds(organization_id,id,sale_id,product_id,quantity,amount,restock,reason,method,actor)
 values(p_org,p_id,p_sale,p_item,p_qty,item.price*p_qty,p_restock,p_reason,p_method,p_actor);
 if p_restock then
 if not exists(select from public.business_products where organization_id=p_org and id=p_item and kind='stock') then raise exception 'Service cannot be restocked'; end if;
 update public.business_stock set average_cost=case when quantity=0 then item.unit_cost else (quantity*average_cost+p_qty*item.unit_cost)/(quantity+p_qty) end,quantity=quantity+p_qty
 where organization_id=p_org and branch_id=sale.branch_id and product_id=p_item;
 insert into public.business_movements(organization_id,branch_id,product_id,sale_id,delta,reason,actor) values(p_org,sale.branch_id,p_item,p_sale,p_qty,'Refund '||p_id,p_actor);
 end if;
 return p_id;
end $$;
revoke all on function public.business_refund(uuid,uuid,uuid,uuid,uuid,integer,boolean,text,text) from public,anon,authenticated;
grant execute on function public.business_refund(uuid,uuid,uuid,uuid,uuid,integer,boolean,text,text) to service_role;
commit;
