-- Run on a disposable database after applying the business migration.
begin;
do $$
declare org uuid:=gen_random_uuid(); other_org uuid:=gen_random_uuid(); owner_id uuid:=gen_random_uuid();
 branch uuid; product uuid; service uuid; sale uuid:=gen_random_uuid(); items jsonb; payments jsonb; rejected boolean; req uuid:=gen_random_uuid(); supplier uuid; purchase uuid; off_id uuid:=gen_random_uuid();
 sync_date timestamptz:=now(); offline jsonb; report jsonb;
begin
 insert into public.business_entitlements values(org,'starter',now()+interval '1 day'),(other_org,'starter',now()+interval '1 day');
 insert into public.business_owner_grants values(org,owner_id);
 perform public.business_configure(org,owner_id,'profile','{"name":"Shop","category":"Retail","address":"","phone":"","email":"","footer":""}');
 perform public.business_configure(org,owner_id,'branch','{"name":"Main","address":"","phone":""}');
 select id into strict branch from public.business_branches where organization_id=org;
 rejected:=false;
 begin perform public.business_configure(org,owner_id,'branch','{"name":"Extra","address":"","phone":""}'); exception when raise_exception then rejected:=true; end;
 if not rejected then raise exception 'Branch cap failed'; end if;
 rejected:=false;
 begin perform private.business_owner(other_org,owner_id); exception when raise_exception then rejected:=true; end;
 if not rejected then raise exception 'Cross-tenant access'; end if;
 perform public.business_configure(org,owner_id,'product','{"name":"Tea","category":"Food","sku":"tea","price":"12.34","kind":"stock"}');
 perform public.business_configure(org,owner_id,'product','{"name":"Delivery","category":"Services","sku":"delivery","price":"1","kind":"service"}');
 select id into strict product from public.business_products where organization_id=org and sku='tea';
 select id into strict service from public.business_products where organization_id=org and sku='delivery';
 perform public.business_configure(org,owner_id,'stock',jsonb_build_object('branch',branch,'product',product,'delta',5,'reason','Initial count'));
 items:=jsonb_build_array(jsonb_build_object('id',product,'quantity',2,'price',12.34),jsonb_build_object('id',service,'quantity',1,'price',1));
 payments:='[{"method":"cash","amount":"20.00"},{"method":"transfer","amount":"5.68"}]';
 perform public.business_checkout(org,owner_id,branch,sale,items,payments);
 perform public.business_checkout(org,owner_id,branch,sale,items,payments);
 if (select total from public.business_sales where organization_id=org and id=sale)<>25.68 or
 (select quantity from public.business_stock where organization_id=org and product_id=product)<>3 or
 (select count(*) from public.business_movements where organization_id=org)<>2 then raise exception 'Sale totals/stock/idempotency failed'; end if;
 rejected:=false;
 begin perform public.business_checkout(org,owner_id,branch,gen_random_uuid(),items,'[{"method":"cash","amount":"1"}]'); exception when raise_exception then rejected:=true; end;
 if not rejected or (select count(*) from public.business_sales where organization_id=org)<>1 or
 (select quantity from public.business_stock where organization_id=org and product_id=product)<>3 then raise exception 'Payment rollback failed'; end if;
 perform public.business_command(org,owner_id,req,'contact','{"kind":"supplier","name":"Supplier","phone":"","email":"","address":"","notes":""}');
 perform public.business_command(org,owner_id,req,'contact','{"kind":"supplier","name":"Supplier","phone":"","email":"","address":"","notes":""}');
 select id into strict supplier from public.business_contacts where organization_id=org;
 perform public.business_operate(org,owner_id,'order',jsonb_build_object('branch',branch,'product',product,'supplier',supplier,'quantity',20,'cost',4));
 select id into strict purchase from public.business_orders where organization_id=org;
 perform public.business_operate(org,owner_id,'receive',jsonb_build_object('order',purchase,'quantity',3));
 if (select quantity from public.business_stock where organization_id=org and product_id=product)<>6 then raise exception 'Partial receipt failed';end if;
 perform public.business_refund(org,owner_id,gen_random_uuid(),sale,product,1,true,'cash','Returned sealed');
 offline:=public.business_sync_cash(org,owner_id,branch,off_id,sync_date,jsonb_build_array(jsonb_build_object('id',product,'quantity',10,'price',12.34)),123.4);
 if not offline ? 'error' or not exists(select from public.business_offline_intake where id=off_id and conflict is not null and sale_id is null) then raise exception 'Offline conflict lost';end if;
 perform public.business_operate(org,owner_id,'receive',jsonb_build_object('order',purchase,'quantity',4));
 offline:=public.business_sync_cash(org,owner_id,branch,off_id,sync_date,jsonb_build_array(jsonb_build_object('id',product,'quantity',10,'price',12.34)),123.4);
 if offline->>'id'<>off_id::text or not exists(select from public.business_offline_intake where id=off_id and sale_id=off_id and conflict is null) then raise exception 'Offline retry failed';end if;
 perform public.business_operate(org,owner_id,'expense',jsonb_build_object('branch',branch,'category','Utilities','description','Power','amount',20,'method','cash','incurred',(now() at time zone 'Africa/Lagos')::date));
 report:=public.business_summary(org,owner_id,current_date-1,current_date+1);
 if (report->>'sales')::numeric<>149.08 or (report->>'refunds')::numeric<>12.34 or (report->>'expenses')::numeric<>20 or report->>'net' is not null then raise exception 'Report arithmetic or missing-cost handling failed: %',report;end if;
 perform public.manage_business_cashier(org,owner_id,'cashier@example.invalid',branch);
 update public.business_cashiers set user_id=other_org where organization_id=org and email='cashier@example.invalid';
 perform private.business_register_access(org,other_org,branch);
 rejected:=false;
 begin perform private.business_register_access(org,other_org,gen_random_uuid());exception when raise_exception then rejected:=true;end;
 if not rejected then raise exception 'Cashier could sell in another branch';end if;
 rejected:=false;
 begin perform private.business_owner(org,other_org);exception when raise_exception then rejected:=true;end;
 if not rejected then raise exception 'Cashier obtained owner access';end if;
 perform public.manage_business_cashier(org,owner_id,'cashier@example.invalid',null);
 rejected:=false;
 begin perform private.business_register_access(org,other_org,branch);exception when raise_exception then rejected:=true;end;
 if not rejected then raise exception 'Revoked cashier retained access';end if;
 if has_table_privilege('authenticated','public.business_sales','select') or has_function_privilege('anon','public.business_checkout(uuid,uuid,uuid,uuid,jsonb,jsonb)','execute') then raise exception 'Direct browser access granted'; end if;
end $$;
rollback;
