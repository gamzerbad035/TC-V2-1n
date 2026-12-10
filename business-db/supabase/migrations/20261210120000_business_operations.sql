begin;
create schema if not exists private;
revoke all on schema private from public,anon,authenticated;
grant usage on schema private to service_role;

-- Provision these through the subscription backend. Existing organisations do not opt in implicitly.
create table public.business_plans (
  code text primary key,
  branch_limit integer not null check (branch_limit > 0),
  product_limit integer check (product_limit > 0)
);
insert into public.business_plans values ('starter',1,500),('growth',3,3000),('business',10,null);

create table public.business_entitlements (
  organization_id uuid primary key,
  plan text not null references public.business_plans(code),
  valid_until timestamptz not null
);

-- External identifiers originate in the cooperative identity project.
-- A module access grant is narrower than ownership of a cooperative account.
create table public.business_owner_grants (
  organization_id uuid not null references public.business_entitlements,
  user_id uuid not null,
  primary key (organization_id,user_id)
);

create table public.business_profiles (
  organization_id uuid primary key references public.business_entitlements,
  name text not null check (length(trim(name)) between 1 and 160),
  category text not null check (category in ('Retail','Supermarket','Restaurant','Pharmacy','Fashion','Services')),
  phone text not null default '', email text not null default '', address text not null default '',
  footer text not null default '', currency text not null default 'NGN' check (currency='NGN'),
  timezone text not null default 'Africa/Lagos'
);

create table public.business_branches (
  organization_id uuid not null references public.business_profiles,
  id uuid not null default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 160),
  address text not null default '', phone text not null default '',
  primary key (organization_id,id), unique (organization_id,name)
);

create table public.business_products (
  organization_id uuid not null references public.business_profiles,
  id uuid not null default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 160),
  sku text not null check (length(trim(sku)) between 1 and 80),
  barcode text, category text not null default '',
  kind text not null check (kind in ('stock','service')),
  price numeric(15,2) not null check (price >= 0 and price <> 'NaN'),
  archived boolean not null default false,
  primary key (organization_id,id), unique(organization_id,sku), unique(organization_id,barcode)
);

create table public.business_stock (
  organization_id uuid not null, branch_id uuid not null, product_id uuid not null,
  quantity integer not null default 0 check (quantity >= 0),
  primary key (organization_id,branch_id,product_id),
  foreign key (organization_id,branch_id) references public.business_branches,
  foreign key (organization_id,product_id) references public.business_products
);

create table public.business_sales (
  organization_id uuid not null, id uuid not null, branch_id uuid not null,
  cashier uuid not null, created_at timestamptz not null default now(),
  total numeric(15,2) not null default 0,
  request jsonb not null, receipt_header jsonb not null,
  primary key (organization_id,id), foreign key (organization_id,branch_id) references public.business_branches
);
create index business_sales_branch_date on public.business_sales(organization_id,branch_id,created_at desc);

create table public.business_sale_items (
  organization_id uuid not null, sale_id uuid not null, product_id uuid not null,
  name text not null, price numeric(15,2) not null, quantity integer not null check(quantity>0),
  primary key (organization_id,sale_id,product_id),
  foreign key (organization_id,sale_id) references public.business_sales,
  foreign key (organization_id,product_id) references public.business_products
);
create table public.business_payments (
  organization_id uuid not null, sale_id uuid not null, position integer not null,
  method text not null check(method in ('cash','transfer','card')),
  amount numeric(15,2) not null check(amount>0 and amount <> 'NaN'),
  reference text, verification text not null default 'manual' check(verification='manual'),
  primary key(organization_id,sale_id,position),
  foreign key(organization_id,sale_id) references public.business_sales
);
create table public.business_movements (
  id bigint generated always as identity primary key, organization_id uuid not null,
  branch_id uuid not null, product_id uuid not null, sale_id uuid,
  delta integer not null check(delta<>0), reason text not null check(length(trim(reason))>0),
  actor uuid not null, created_at timestamptz not null default now(),
  foreign key(organization_id,branch_id,product_id) references public.business_stock,
  foreign key(organization_id,sale_id) references public.business_sales
);
create index business_movements_history on public.business_movements(organization_id,branch_id,product_id,created_at desc);

-- Only application handlers with a verified tenant session can invoke mutations.
do $$ declare t text; begin
 foreach t in array array['plans','entitlements','owner_grants','profiles','branches','products','stock','sales','sale_items','payments','movements'] loop
  execute format('alter table public.business_%I enable row level security',t);
  execute format('revoke all on public.business_%I from public,anon,authenticated',t);
  execute format('grant all on public.business_%I to service_role',t);
 end loop;
end $$;

create function private.business_owner(p_org uuid,p_actor uuid)
returns public.business_plans language plpgsql set search_path='' as $$
declare plan public.business_plans;
begin
 select p.* into strict plan from public.business_entitlements e
 join public.business_plans p on p.code=e.plan
 join public.business_owner_grants a on a.organization_id=e.organization_id
 where e.organization_id=p_org
 and a.user_id=p_actor and e.valid_until>now() for update of e;
 return plan;
exception when no_data_found then raise exception 'Business access unavailable';
end $$;

create function public.business_configure(p_org uuid,p_actor uuid,p_action text,p_data jsonb)
returns void language plpgsql set search_path='' as $$
declare plan public.business_plans; branch uuid; product uuid; delta integer;
begin
 plan := private.business_owner(p_org,p_actor);
 case p_action
 when 'profile' then
  insert into public.business_profiles(organization_id,name,category,address,phone,email,footer)
  values(p_org,p_data->>'name',p_data->>'category',p_data->>'address',p_data->>'phone',p_data->>'email',p_data->>'footer')
  on conflict(organization_id) do update set name=excluded.name,category=excluded.category,address=excluded.address,
   phone=excluded.phone,email=excluded.email,footer=excluded.footer;
 when 'branch' then
  if (select count(*) from public.business_branches where organization_id=p_org)>=plan.branch_limit then raise exception 'Branch limit reached'; end if;
  insert into public.business_branches(organization_id,name,address,phone) values(p_org,p_data->>'name',p_data->>'address',p_data->>'phone');
 when 'product' then
  if (select count(*) from public.business_products where organization_id=p_org and not archived)>=plan.product_limit then raise exception 'Product limit reached'; end if;
  insert into public.business_products(organization_id,name,sku,barcode,category,kind,price)
  values(p_org,p_data->>'name',p_data->>'sku',nullif(p_data->>'barcode',''),p_data->>'category',p_data->>'kind',(p_data->>'price')::numeric);
 when 'stock' then
  product:=(p_data->>'product')::uuid; branch:=(p_data->>'branch')::uuid; delta:=(p_data->>'delta')::integer;
  if not exists(select from public.business_products where organization_id=p_org and id=product and kind='stock' and not archived) then raise exception 'Select an active stock item'; end if;
  insert into public.business_stock values(p_org,branch,product,0) on conflict do nothing;
  update public.business_stock set quantity=quantity+delta where organization_id=p_org and branch_id=branch and product_id=product;
  insert into public.business_movements(organization_id,branch_id,product_id,delta,reason,actor) values(p_org,branch,product,delta,p_data->>'reason',p_actor);
 else raise exception 'Unknown business action';
 end case;
end $$;

create function private.business_register_access(p_org uuid,p_actor uuid,p_branch uuid)
returns void language plpgsql set search_path='' as $$
begin
 perform private.business_owner(p_org,p_actor);
end $$;
revoke all on function private.business_register_access(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function private.business_register_access(uuid,uuid,uuid) to service_role;

create function public.business_checkout(p_org uuid,p_actor uuid,p_branch uuid,p_id uuid,p_items jsonb,p_payments jsonb)
returns uuid language plpgsql set search_path='' as $$
declare prior public.business_sales; header jsonb; payload jsonb; item jsonb; product public.business_products;
 qty integer; sale_total numeric:=0; paid numeric:=0; amount numeric; pos integer:=0;
begin
 perform private.business_register_access(p_org,p_actor,p_branch);
 payload:=jsonb_build_object('items',p_items,'payments',p_payments);
 select * into prior from public.business_sales where organization_id=p_org and id=p_id;
 if found then
  if prior.cashier<>p_actor or prior.branch_id<>p_branch or prior.request<>payload then raise exception 'Transaction ID already used'; end if;
  return p_id;
 end if;
 if coalesce(jsonb_array_length(p_items),0) not between 1 and 250 or coalesce(jsonb_array_length(p_payments),0) not between 1 and 10 then raise exception 'Invalid cart or payments'; end if;
 select to_jsonb(p)||jsonb_build_object('branch',b.name) into strict header from public.business_profiles p
 join public.business_branches b using(organization_id) where p.organization_id=p_org and b.id=p_branch;
 insert into public.business_sales(organization_id,id,branch_id,cashier,request,receipt_header) values(p_org,p_id,p_branch,p_actor,payload,header);
 for item in select value from jsonb_array_elements(p_items) loop
  select * into strict product from public.business_products where organization_id=p_org and id=(item->>'id')::uuid and not archived;
  qty:=(item->>'quantity')::integer;
  if qty is null or qty<=0 or product.price is distinct from (item->>'price')::numeric then raise exception 'Check quantity and current price'; end if;
  if product.kind='stock' then
   update public.business_stock set quantity=quantity-qty where organization_id=p_org and branch_id=p_branch and product_id=product.id and quantity>=qty;
   if not found then raise exception 'Insufficient branch stock'; end if;
   insert into public.business_movements(organization_id,branch_id,product_id,sale_id,delta,reason,actor) values(p_org,p_branch,product.id,p_id,-qty,'Sale',p_actor);
  end if;
  insert into public.business_sale_items values(p_org,p_id,product.id,product.name,product.price,qty);
  sale_total:=sale_total+product.price*qty;
 end loop;
 for item in select value from jsonb_array_elements(p_payments) loop
  amount:=(item->>'amount')::numeric;
  if amount<>round(amount,2) then raise exception 'Invalid payment precision'; end if;
  pos:=pos+1;
  insert into public.business_payments(organization_id,sale_id,position,method,amount,reference) values(p_org,p_id,pos,item->>'method',amount,item->>'reference');
  paid:=paid+amount;
 end loop;
 if sale_total<>paid then raise exception 'Payments must match the total'; end if;
 update public.business_sales set total=sale_total where organization_id=p_org and id=p_id;
 return p_id;
end $$;
revoke all on function private.business_owner(uuid,uuid), public.business_configure(uuid,uuid,text,jsonb), public.business_checkout(uuid,uuid,uuid,uuid,jsonb,jsonb) from public,anon,authenticated;
grant execute on function private.business_owner(uuid,uuid), public.business_configure(uuid,uuid,text,jsonb), public.business_checkout(uuid,uuid,uuid,uuid,jsonb,jsonb) to service_role;
commit;
