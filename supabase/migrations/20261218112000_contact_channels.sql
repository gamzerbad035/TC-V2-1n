-- Older messages went to info. Confirmed homepage enquiries default to enquiry.
alter table public.website_enquiries add column channel text not null default 'info'
  check (channel in ('support','enquiry','info'));
alter table public.website_enquiries alter column channel set default 'enquiry';
update public.console_settings set support_email='support@coovantaos.com.ng'
  where singleton is true and support_email='info@coovantaos.com.ng';
