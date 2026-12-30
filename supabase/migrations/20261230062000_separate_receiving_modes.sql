-- Preserve existing account IDs, customer links, receipts and per-merchant uniqueness.
alter table public.cooperative_receiving_accounts
  drop constraint cooperative_receiving_accounts_organization_id_key,
  add constraint cooperative_receiving_org_mode unique (organization_id,mode);

-- Serialize setup with changes to the connection. A client that read stale
-- credentials must never reserve the next slot or start a provider request.
create or replace function public.claim_cooperative_receiving_account(
  p_org uuid,p_key text,p_mode text,p_lease uuid
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare a public.cooperative_receiving_accounts%rowtype;
begin
  perform 1 from public.paystack_settings
    where organization_id=p_org and is_enabled
      and p_mode in ('live','test') and split_part(secret_key,'_',2)=p_mode
      and encode(sha256(convert_to(secret_key,'UTF8')),'hex')=p_key
    for update;
  if not found then raise exception 'Connection changed'; end if;

  insert into public.cooperative_receiving_accounts(organization_id,key_fingerprint,mode)
    values(p_org,p_key,p_mode) on conflict(organization_id,mode) do nothing;
  select * into strict a from public.cooperative_receiving_accounts
    where organization_id=p_org and mode=p_mode for update;
  if a.key_fingerprint<>p_key then raise exception 'Merchant mismatch'; end if;
  if a.status='active' then return to_jsonb(a); end if;
  if a.lease_until>now() then raise exception 'Setup in progress'; end if;
  update public.cooperative_receiving_accounts
    set lease_id=p_lease, lease_until=now()+interval '3 minutes'
    where id=a.id returning * into a;
  return to_jsonb(a);
end $$;
revoke all on function public.claim_cooperative_receiving_account(uuid,text,text,uuid) from public,anon,authenticated;
grant execute on function public.claim_cooperative_receiving_account(uuid,text,text,uuid) to service_role;

-- Close the race between the API's ownership check and a concurrent claim.
create function public.guard_receiving_merchant() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if new.organization_id is not null and
    (new.secret_key is distinct from old.secret_key or new.public_key is distinct from old.public_key)
    and exists (
      select 1 from public.cooperative_receiving_accounts a
       where a.organization_id=new.organization_id and (
         a.lease_until>now() or a.mode='live' or
         (a.mode=split_part(new.secret_key,'_',2) and
           (a.key_fingerprint is distinct from encode(sha256(convert_to(new.secret_key,'UTF8')),'hex')
            or (a.mode=split_part(old.secret_key,'_',2) and new.public_key is distinct from old.public_key)))
       )
    ) then raise exception 'Payment connection is reserved'; end if;
  return new;
end $$;
revoke all on function public.guard_receiving_merchant() from public,anon,authenticated;
create trigger guard_receiving_merchant before update of public_key,secret_key
  on public.paystack_settings for each row execute function public.guard_receiving_merchant();
