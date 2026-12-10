begin;
create table public.business_contacts(
 organization_id uuid not null references public.business_profiles, id uuid not null default gen_random_uuid(),
 kind text not null check(kind in ('customer','supplier')), name text not null check(length(trim(name))>0),
 phone text not null default '', email text not null default '', address text not null default '', notes text not null default '',
 primary key(organization_id,id)
);
create table public.business_orders(
 organization_id uuid not null, id uuid not null default gen_random_uuid(), branch_id uuid not null,
 supplier uuid not null, product_id uuid not null, quantity integer not null check(quantity>0),
 received integer not null default 0 check(received between 0 and quantity),
 unit_cost numeric(15,2) not null check(unit_cost>=0 and unit_cost<>'NaN'),
 created_at timestamptz not null default now(), actor uuid not null references auth.users(id),
 primary key(organization_id,id),foreign key(organization_id,branch_id) references public.business_branches,
 foreign key(organization_id,product_id) references public.business_products,foreign key(organization_id,supplier) references public.business_contacts
);
create table public.business_expenses(
 organization_id uuid not null, id uuid not null default gen_random_uuid(),branch_id uuid not null,
 category text not null check(length(trim(category))>0),description text not null check(length(trim(description))>0),
 amount numeric(15,2) not null check(amount>0 and amount<>'NaN'),incurred date not null,
 method text not null check(method in ('cash','card','transfer')), actor uuid not null references auth.users(id),
 primary key(organization_id,id),foreign key(organization_id,branch_id) references public.business_branches
);
alter table public.business_stock add column average_cost numeric(18,6);
alter table public.business_sale_items add column unit_cost numeric(18,6);
alter table public.business_movements add column order_id uuid,
 add foreign key(organization_id,order_id) references public.business_orders;

do $$ declare t text;begin
 foreach t in array array['contacts','orders','expenses'] loop
 execute format('alter table public.business_%I enable row level security',t);
 execute format('revoke all on public.business_%I from public,anon,authenticated',t);
 execute format('grant all on public.business_%I to service_role',t);
 end loop;
end $$;

create function private.business_snapshot_cost() returns trigger language plpgsql set search_path='' as $$
begin
 select case when p.kind='service' then 0 else s.average_cost end into new.unit_cost
 from public.business_products p join public.business_sales sale on sale.organization_id=p.organization_id and sale.id=new.sale_id
 left join public.business_stock s on s.organization_id=p.organization_id and s.product_id=p.id and s.branch_id=sale.branch_id
 where p.organization_id=new.organization_id and p.id=new.product_id;
 return new;
end $$;
create trigger business_snapshot_cost before insert on public.business_sale_items for each row execute function private.business_snapshot_cost();

create function public.business_operate(p_org uuid,p_actor uuid,p_action text,p_data jsonb)
returns void language plpgsql set search_path='' as $$
declare plan public.business_plans; po public.business_orders; qty integer; item uuid; branch uuid; supplier uuid;
begin
 plan:=private.business_owner(p_org,p_actor);
 case p_action
 when 'contact' then
 insert into public.business_contacts(organization_id,kind,name,phone,email,address,notes) values(p_org,p_data->>'kind',p_data->>'name',p_data->>'phone',p_data->>'email',p_data->>'address',p_data->>'notes');
 when 'expense' then
 insert into public.business_expenses(organization_id,branch_id,category,description,amount,incurred,method,actor)
 values(p_org,(p_data->>'branch')::uuid,p_data->>'category',p_data->>'description',(p_data->>'amount')::numeric,(p_data->>'incurred')::date,p_data->>'method',p_actor);
 when 'order' then
 supplier:=(p_data->>'supplier')::uuid;item:=(p_data->>'product')::uuid;
 if not exists(select from public.business_contacts where organization_id=p_org and id=supplier and kind='supplier') then raise exception 'Select a supplier'; end if;
 if not exists(select from public.business_products where organization_id=p_org and id=item and kind='stock' and not archived) then raise exception 'Select a stock item'; end if;
 insert into public.business_orders(organization_id,branch_id,supplier,product_id,quantity,unit_cost,actor)
 values(p_org,(p_data->>'branch')::uuid,supplier,item,(p_data->>'quantity')::integer,(p_data->>'cost')::numeric,p_actor);
 when 'receive' then
 select * into strict po from public.business_orders where organization_id=p_org and id=(p_data->>'order')::uuid for update;
 qty:=(p_data->>'quantity')::integer;
 if qty<=0 or qty>po.quantity-po.received then raise exception 'Quantity exceeds outstanding order'; end if;
 insert into public.business_stock(organization_id,branch_id,product_id,quantity,average_cost) values(p_org,po.branch_id,po.product_id,qty,po.unit_cost)
 on conflict(organization_id,branch_id,product_id) do update set
 average_cost=case when business_stock.quantity=0 then po.unit_cost else
 (business_stock.quantity*business_stock.average_cost+qty*po.unit_cost)/(business_stock.quantity+qty) end,
 quantity=business_stock.quantity+qty;
 update public.business_orders set received=received+qty where organization_id=p_org and id=po.id;
 insert into public.business_movements(organization_id,branch_id,product_id,delta,reason,actor,order_id)
 values(p_org,po.branch_id,po.product_id,qty,'Goods received',p_actor,po.id);
 else raise exception 'Unknown operation';
 end case;
end $$;
revoke all on function public.business_operate(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.business_operate(uuid,uuid,text,jsonb) to service_role;
commit;
