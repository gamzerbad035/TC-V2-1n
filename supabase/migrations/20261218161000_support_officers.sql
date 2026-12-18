-- Staff accounts have no Supabase auth identity or administrative role.
create table public.desk_officers (
 id uuid primary key default gen_random_uuid(),
 seat smallint not null check(seat in (1,2)), name text not null, email text not null check(email=lower(email)),
 title text not null, permissions text[] not null default '{}',
 state text not null default 'invited' check(state in ('invited','active','suspended','retired')),
 revision uuid not null default gen_random_uuid(),
 invite_hash text unique, invite_until timestamptz, password_hash text,
 challenge text unique, code_hash text, code_until timestamptz,
 session_hash text unique, session_until timestamptz, last_seen timestamptz,
 created_at timestamptz not null default now(),
 check (state <> 'active' or password_hash is not null),
 check (permissions <@ array['whatsapp','wa_reply','live','support','enquiry','email_reply','tickets','resolve','lookup','diagnostics'])
);
create unique index desk_current_seat on public.desk_officers(seat) where state <> 'retired';
create unique index desk_current_email on public.desk_officers(email) where state <> 'retired';
create table public.desk_tickets (
 id bigint generated always as identity primary key, subject text not null, details text not null,
 source text not null check(source in ('WhatsApp','Live chat','Email','Other')),
 priority text not null check(priority in ('Normal','High','Urgent')),
 status text not null default 'New' check(status in ('New','Assigned','In progress','Awaiting customer','Escalated','Resolved','Closed')),
 assignee uuid, created_by uuid not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index desk_ticket_activity on public.desk_tickets(updated_at desc);
create table public.desk_notes (
 id bigint generated always as identity primary key, ticket bigint not null references public.desk_tickets(id),
 author text not null, body text not null, created_at timestamptz not null default now()
);
create index desk_note_history on public.desk_notes(ticket,id);
create table public.desk_events (
 id bigint generated always as identity primary key, actor uuid not null, actor_name text not null,
 action text not null, reference text, created_at timestamptz not null default now()
);
create index desk_event_activity on public.desk_events(actor,created_at desc);
create table public.desk_mail_replies (
 source_id uuid primary key, officer uuid not null, name text not null, body text not null, status text not null default 'pending',
 created_at timestamptz not null default now()
);
alter table public.desk_officers enable row level security;
alter table public.desk_tickets enable row level security;
alter table public.desk_notes enable row level security;
alter table public.desk_events enable row level security;
alter table public.desk_mail_replies enable row level security;
revoke all on public.desk_officers,public.desk_tickets,public.desk_notes,public.desk_events,public.desk_mail_replies from public,anon,authenticated;
grant select,insert,update on public.desk_officers,public.desk_tickets,public.desk_mail_replies to service_role;
grant select,insert on public.desk_notes,public.desk_events to service_role;
grant usage,select on public.desk_tickets_id_seq,public.desk_notes_id_seq,public.desk_events_id_seq to service_role;

-- Removing a permission must never strand a customer with an unavailable agent.
create function public.desk_release() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.state<>'active' or not ('wa_reply'=any(new.permissions)) then
  update public.wa_threads set state='waiting',owner_id=null,owner_name=null,last_activity=now() where owner_id=new.id and state='active';
 end if;
 if new.state<>'active' or not ('live'=any(new.permissions)) then
  update public.support_conversations set status='waiting',assigned_id=null,assigned_name=null,last_message_at=now()
    where channel='platform' and assigned_id=new.id and status='active';
 end if;
 if new.state<>'active' or not ('tickets'=any(new.permissions)) then
  update public.desk_tickets set status='Escalated',assignee=null,updated_at=clock_timestamp()
   where assignee=new.id and status not in ('Closed','Resolved');
 end if;
 return new;
end $$;
revoke all on function public.desk_release() from public,anon,authenticated;
create trigger desk_release after update of state,permissions on public.desk_officers for each row execute function public.desk_release();
