-- Profile corrections go through the platform-authorized server endpoint.
-- Protect direct Data API writes as well; billing/status updates are unaffected.
create or replace function public.protect_cooperative_profile()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare field text;
begin
  if current_user in ('postgres','supabase_admin') or coalesce(auth.jwt()->>'role','') = 'service_role' then return new; end if;
  foreach field in array array['name','organization_type','year_established','primary_sector','registration_type','registration_number','issuing_authority','date_of_registration','official_phone','official_email','office_street','office_city','office_lga','office_state','office_country','primary_contact_person','email','phone','address'] loop
    if (to_jsonb(old)->field) is distinct from (to_jsonb(new)->field) then
      raise exception 'Cooperative profile details are locked. Request a correction from TrustCoop support.' using errcode = '42501';
    end if;
  end loop;
  return new;
end;
$$;
revoke all on function public.protect_cooperative_profile() from public,anon,authenticated;
create trigger protect_cooperative_profile before update on public.organizations
for each row execute function public.protect_cooperative_profile();
