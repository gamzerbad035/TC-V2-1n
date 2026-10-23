
create table public.support_conversations (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 channel text not null check(channel in ('platform','members')),
 requester_id uuid not null,
 requester_name text not null,
 status text not null default 'waiting' check(status in ('assistant','waiting','active','resolved')),
 assigned_id uuid,
 assigned_name text,
 last_message_at timestamptz not null default now(),
 created_at timestamptz not null default now(),
 resolved_at timestamptz,
 check ((assigned_id is null) = (assigned_name is null))
);
create unique index support_one_open_request on public.support_conversations(channel,organization_id,requester_id) where status <> 'resolved';
create index support_queue on public.support_conversations(channel,organization_id,status,last_message_at desc);
create table public.support_messages (
 id bigint generated always as identity primary key,
 conversation_id uuid not null references public.support_conversations(id) on delete cascade,
 client_id uuid not null default gen_random_uuid(),
 sender_id uuid,
 sender_role text not null check(sender_role in ('requester','agent','assistant','system')),
 sender_name text not null,
 body text not null check(length(body) between 1 and 4000),
 created_at timestamptz not null default now(),
 unique(conversation_id,client_id)
);
create index support_transcript on public.support_messages(conversation_id,id);
alter table public.support_conversations enable row level security;
alter table public.support_messages enable row level security;
revoke all on public.support_conversations, public.support_messages from public,anon,authenticated;
grant all on public.support_conversations, public.support_messages to service_role;
grant usage,select on sequence public.support_messages_id_seq to service_role;

-- Private API: session identity and tenant scope are derived by the server, never from browser fields.
-- A conversation lock serializes assignment, messages and delayed AI responses.
create function public.support_chat_action(p_id uuid,p_channel text,p_org uuid,p_actor uuid,p_name text,p_agent boolean,p_action text,p_body text default '',p_client uuid default null,p_target uuid default null,p_target_name text default null,p_after bigint default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare c public.support_conversations; mid bigint; old public.support_messages; note text;
begin
 if p_channel not in ('platform','members') or p_actor is null or nullif(trim(p_name),'') is null then raise exception 'Invalid support identity'; end if;
 if p_action='start' then
  if p_agent or p_org is null then raise exception 'Requester required'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_channel||p_org::text||p_actor::text,0));
  select * into c from public.support_conversations where channel=p_channel and organization_id=p_org and requester_id=p_actor and status<>'resolved';
  if c.id is null then
   insert into public.support_conversations(organization_id,channel,requester_id,requester_name,status)
   values(p_org,p_channel,p_actor,left(p_name,150),case when p_channel='platform' then 'assistant' else 'waiting' end) returning * into c;
   insert into public.support_messages(conversation_id,sender_role,sender_name,body)
   values(c.id,'system','Support',case when p_channel='platform' then 'Hello! Welcome to TrustCoop support. How can we help you today? You can ask a question or request an agent.' else 'Hello! Send your question and your cooperative support team will reply here. You can leave this chat and return later.' end);
  end if;
  return to_jsonb(c);
 end if;
 select * into c from public.support_conversations where id=p_id for update;
 if c.id is null or c.channel<>p_channel or (p_org is not null and c.organization_id<>p_org) or (not p_agent and c.requester_id<>p_actor) then raise exception 'Conversation unavailable'; end if;
 if p_action='message' then
  if c.status='resolved' then raise exception 'This conversation is resolved. Start a new conversation.'; end if;
  if p_agent and (c.status<>'active' or c.assigned_id is distinct from p_actor) then raise exception 'Assign this conversation to yourself before replying'; end if;
  if length(trim(p_body)) not between 1 and 4000 or p_client is null then raise exception 'Invalid message'; end if;
  select * into old from public.support_messages where conversation_id=c.id and client_id=p_client;
  if old.id is not null then
   if old.sender_id is distinct from p_actor or old.body<>trim(p_body) then raise exception 'Message retry does not match'; end if;
   return jsonb_build_object('conversation',to_jsonb(c),'messageId',old.id,'replayed',true);
  end if;
  insert into public.support_messages(conversation_id,client_id,sender_id,sender_role,sender_name,body)
  values(c.id,p_client,p_actor,case when p_agent then 'agent' else 'requester' end,left(p_name,150),trim(p_body)) returning id into mid;
 elsif p_action in ('claim','assign') then
  if not p_agent or c.status='resolved' then raise exception 'Agent action unavailable'; end if;
  if p_action='claim' and c.assigned_id is not null and c.assigned_id<>p_actor then raise exception 'Another agent has already joined'; end if;
  if p_target is null or nullif(trim(p_target_name),'') is null then raise exception 'Select an agent'; end if;
  update public.support_conversations set assigned_id=p_target,assigned_name=left(p_target_name,150),status='active' where id=c.id returning * into c;
  note:=c.assigned_name||' joined the conversation.';
 elsif p_action='handoff' then
  if c.status in ('assistant','waiting') then
   update public.support_conversations set status='waiting' where id=c.id returning * into c;
   note:='Your conversation is in the support queue. An agent will reply here when available.';
  end if;
 elsif p_action='resolve' then
  if not p_agent then raise exception 'Agent required'; end if;
  if c.status='resolved' then return to_jsonb(c); end if;
  update public.support_conversations set status='resolved',resolved_at=now() where id=c.id returning * into c;
  note:=p_name||' resolved this conversation.';
 elsif p_action in ('assistant','assistant_handoff') then
  -- Suppress stale AI output after a human takeover or another requester message.
  if p_agent or c.status<>'assistant' or p_after is null or p_after<>(select max(id) from public.support_messages where conversation_id=c.id) then return jsonb_build_object('skipped',true); end if;
  if length(trim(p_body)) not between 1 and 4000 then raise exception 'Invalid assistant message'; end if;
  insert into public.support_messages(conversation_id,sender_role,sender_name,body) values(c.id,'assistant','TrustCoop assistant',trim(p_body));
  if p_action='assistant_handoff' then
   update public.support_conversations set status='waiting' where id=c.id returning * into c;
   note:='Your conversation is in the support queue. An agent will reply here when available.';
  end if;
 else raise exception 'Unsupported action';
 end if;
 if note is not null then insert into public.support_messages(conversation_id,sender_role,sender_name,body) values(c.id,'system','Support',note); end if;
 update public.support_conversations set last_message_at=now() where id=c.id returning * into c;
 return jsonb_build_object('conversation',to_jsonb(c),'messageId',mid,'replayed',false);
end; $$;
revoke all on function public.support_chat_action(uuid,text,uuid,uuid,text,boolean,text,text,uuid,uuid,text,bigint) from public,anon,authenticated;
grant execute on function public.support_chat_action(uuid,text,uuid,uuid,text,boolean,text,text,uuid,uuid,text,bigint) to service_role;
