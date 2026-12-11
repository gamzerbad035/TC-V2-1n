begin;
create table public.business_cashiers(
 organization_id uuid not null, branch_id uuid not null, email text not null check(email=lower(trim(email)) and length(email) between 3 and 254),
 user_id uuid, primary key(organization_id,email),unique(organization_id,user_id),
 foreign key(organization_id,branch_id) references public.business_branches
);
alter table public.business_cashiers enable row level security;
revoke all on public.business_cashiers from public,anon,authenticated;
grant select,insert,update,delete on public.business_cashiers to service_role;
create or replace function private.business_register_access(p_org uuid,p_actor uuid,p_branch uuid)
returns void language plpgsql set search_path='' as $$
begin
 perform 1 from public.business_entitlements e where e.organization_id=p_org and e.valid_until>now() and
 (exists(select from public.business_owner_grants g where g.organization_id=p_org and g.user_id=p_actor)
 or exists(select from public.business_cashiers c where c.organization_id=p_org and c.user_id=p_actor and c.branch_id=p_branch))
 for update;
 if not found then raise exception 'Register access unavailable'; end if;
end $$;
create function public.manage_business_cashier(p_org uuid,p_owner uuid,p_email text,p_branch uuid)
returns void language plpgsql set search_path='' as $$
begin
 perform private.business_owner(p_org,p_owner);
 if p_branch is null then delete from public.business_cashiers where organization_id=p_org and email=p_email;
 else insert into public.business_cashiers(organization_id,branch_id,email) values(p_org,p_branch,p_email)
 on conflict(organization_id,email) do update set branch_id=excluded.branch_id;
 end if;
end $$;
revoke all on function public.manage_business_cashier(uuid,uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.manage_business_cashier(uuid,uuid,text,uuid) to service_role;
commit;
