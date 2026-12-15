-- Older cooperatives can keep their existing details until the profile is updated.
alter table public.organizations
 add column business_description text check (char_length(business_description)<=1000),
 add column social_links text check (char_length(social_links)<=2600);
