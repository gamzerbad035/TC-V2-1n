-- Optional per-offer questions and immutable per-application answers/terms/contact.
-- Existing applications remain readable without fabricated historical answers.
alter table public.cooperative_services
  add column application_questions jsonb not null default '[]'::jsonb
  check (jsonb_typeof(application_questions)='array' and jsonb_array_length(application_questions)<=10);
alter table public.service_applications
  add column application_details jsonb,
  add column request_id uuid,
  add constraint service_application_details_object check (application_details is null or jsonb_typeof(application_details)='object');
create unique index service_application_request_replay on public.service_applications(organization_id,member_id,request_id) where request_id is not null;
-- Existing RLS, scoped read policies, and server-only writes remain in place.
