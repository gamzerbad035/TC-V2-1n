-- One shared queue. Customer mail is visible only via the server's scoped ticket queries.
alter table public.desk_tickets
  add column mailbox text check (mailbox in ('support','enquiry','info')),
  add column customer text,
  add column last_incoming timestamptz,
  alter column created_by drop not null,
  add constraint desk_mail_identity check ((mailbox is null and customer is null and created_by is not null)
    or (mailbox is not null and customer is not null and source='Email'));
create index desk_mail_queue on public.desk_tickets(mailbox,updated_at desc);
create table public.desk_letters (
 id uuid primary key default gen_random_uuid(),
 ticket bigint not null references public.desk_tickets(id),
 direction text not null check(direction in ('in','out')),
 event_key text unique, inbox_id uuid, thread_id uuid, email_id uuid,
 message_id text, body text, author text,
 delivery text check(delivery in ('sending','accepted','unconfirmed')),
 created_at timestamptz not null default clock_timestamp(),
 constraint valid_letter check (
  (direction='in' and inbox_id is not null and thread_id is not null and email_id is not null and event_key is not null)
  or (direction='out' and body is not null and author is not null and delivery is not null))
);
create index desk_history on public.desk_letters(ticket,created_at);
create index desk_thread on public.desk_letters(inbox_id,thread_id);
alter table public.desk_letters enable row level security;
revoke all on public.desk_letters from public,anon,authenticated;
grant select,insert,update on public.desk_letters to service_role;

create function public.desk_incoming(p_key text,p_box text,p_from text,p_subject text,
 p_inbox uuid,p_thread uuid,p_email uuid,p_message text,p_received timestamptz,p_reference bigint)
returns bigint language plpgsql security invoker set search_path='' as $$
declare n bigint;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_from,0));
 select ticket into n from public.desk_letters where event_key=p_key;
 if found then return n; end if;
 select t.id into n from public.desk_tickets t join public.desk_letters m on m.ticket=t.id
 where m.inbox_id=p_inbox and m.thread_id=p_thread and t.mailbox=p_box and t.customer=p_from
 limit 1 for update of t;
 if n is null and p_reference is not null then
   select id into n from public.desk_tickets where id=p_reference and mailbox=p_box and customer=p_from for update;
 end if;
 if n is null then
   insert into public.desk_tickets(subject,details,source,priority,mailbox,customer,last_incoming)
   values(p_subject,'','Email','Normal',p_box,p_from,p_received) returning id into n;
 else
   update public.desk_tickets set last_incoming=p_received, updated_at=clock_timestamp(),
    status=case when status='Escalated' then status when assignee is null then 'New' else 'In progress' end
   where id=n and last_incoming<=p_received;
 end if;
 insert into public.desk_letters(ticket,direction,event_key,inbox_id,thread_id,email_id,message_id,created_at)
 values(n,'in',p_key,p_inbox,p_thread,p_email,p_message,p_received);
 return n;
end $$;
revoke all on function public.desk_incoming(text,text,text,text,uuid,uuid,uuid,text,timestamptz,bigint) from public,anon,authenticated;
grant execute on function public.desk_incoming(text,text,text,text,uuid,uuid,uuid,text,timestamptz,bigint) to service_role;

-- A stale tab cannot reserve a second reply or overwrite a newly arrived message.
create function public.desk_reserve_reply(p_ticket bigint,p_version timestamptz,p_body text,p_author text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare k uuid;
begin
 update public.desk_tickets set updated_at=clock_timestamp()
 where id=p_ticket and updated_at=p_version and mailbox is not null and status not in ('Closed','Resolved');
 if not found then return null; end if;
 insert into public.desk_letters(ticket,direction,body,author,delivery)
 values(p_ticket,'out',p_body,p_author,'sending') returning id into k;
 return k;
end $$;
revoke all on function public.desk_reserve_reply(bigint,timestamptz,text,text) from public,anon,authenticated;
grant execute on function public.desk_reserve_reply(bigint,timestamptz,text,text) to service_role;

create function public.desk_release_mail() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 update public.desk_tickets set assignee=null,
 status=case when status in ('Closed','Resolved') then status else 'Escalated' end,
 updated_at=clock_timestamp()
 where assignee=new.id and mailbox is not null and
 (new.state<>'active' or not (new.permissions @> array['tickets',mailbox]));
 return new;
end $$;
revoke all on function public.desk_release_mail() from public,anon,authenticated;
create trigger release_mail after update of state,permissions on public.desk_officers
for each row execute function public.desk_release_mail();
