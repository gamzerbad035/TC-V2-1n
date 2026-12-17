-- Public WhatsApp enquiries are never a cooperative identity or an authentication factor.
create table public.wa_threads (
 id uuid primary key default gen_random_uuid(),
 line_id text not null, customer text not null, display_name text not null,
 state text not null default 'bot' check(state in ('bot','waiting','active','resolved','stopped')),
 owner_id uuid, owner_name text,
 last_inbound timestamptz not null, last_activity timestamptz not null default now(),
 preview text not null default '',
 unique(line_id,customer)
);
create index wa_recent on public.wa_threads(last_activity desc);
create index wa_queue on public.wa_threads(state,last_activity desc);
create table public.wa_messages(
 id uuid primary key default gen_random_uuid(),
 thread_id uuid not null references public.wa_threads(id) on delete cascade,
 provider_id text unique, request_key text unique,
 sender text not null check(sender in ('customer','assistant','agent')),
 agent_id uuid, body text not null,
 delivery text not null check(delivery in ('received','pending','accepted','sent','delivered','read','failed','unknown')),
 created_at timestamptz not null default clock_timestamp()
);
create index wa_history on public.wa_messages(thread_id,created_at desc);
alter table public.wa_threads enable row level security;
alter table public.wa_messages enable row level security;
revoke all on public.wa_threads,public.wa_messages from public,anon,authenticated;
grant select,insert,update on public.wa_threads,public.wa_messages to service_role;

-- Lock the thread before evaluating handoff state. Repeated deliveries must
-- neither reopen a resolved ticket nor trigger a second automated reply.
create function public.wa_receive(p_line text,p_customer text,p_name text,p_time timestamptz,
 p_wamid text,p_body text,p_intent text,p_auto boolean)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare t public.wa_threads; mid uuid; next_state text; should_reply boolean := false;
begin
 insert into public.wa_threads(line_id,customer,display_name,last_inbound)
 values(p_line,p_customer,p_name,p_time) on conflict(line_id,customer) do nothing;
 select * into strict t from public.wa_threads where line_id=p_line and customer=p_customer for update;
 if t.state='stopped' and p_intent<>'start' then return null; end if;
 insert into public.wa_messages(thread_id,provider_id,sender,body,delivery,created_at)
 values(t.id,p_wamid,'customer',p_body,'received',p_time)
 on conflict(provider_id) do nothing returning id into mid;
 if mid is null then return null; end if;
 if p_time < t.last_inbound and p_intent <> 'stop' then return null; end if;
 next_state:=t.state;
 if p_intent='stop' then next_state:='stopped';
 elsif t.state in ('active','waiting') then next_state:=t.state;
 elsif not p_auto or p_time <= now()-interval '24 hours' then next_state:='waiting';
 else
   next_state:=case when p_intent='human' then 'waiting' else 'bot' end;
   should_reply:=true;
 end if;
 update public.wa_threads set state=next_state,display_name=p_name,
 last_inbound=greatest(last_inbound,p_time),last_activity=clock_timestamp(),preview=left(p_body,140),
 owner_id=case when next_state='active' then owner_id end,
 owner_name=case when next_state='active' then owner_name end where id=t.id;
 if should_reply then return jsonb_build_object('thread',t.id,'state',next_state); end if;
 return null;
end $$;

-- Reserve the send exactly once, checking ownership and the last customer
-- message in the same transaction. Only the server can call this function.
create function public.wa_reserve(p_thread uuid,p_line text,p_actor uuid,p_expected text,p_key text,p_body text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare t public.wa_threads; mid uuid;
begin
 select * into t from public.wa_threads where id=p_thread and line_id=p_line for update;
 if not found or t.last_inbound <= now()-interval '24 hours' or t.state<>p_expected then return null; end if;
 if p_actor is null then
   if t.state not in ('bot','waiting') then return null; end if;
 elsif t.state<>'active' or t.owner_id is distinct from p_actor then return null; end if;
 insert into public.wa_messages(thread_id,request_key,sender,body,agent_id,delivery)
 values(t.id,p_key,case when p_actor is null then 'assistant' else 'agent' end,p_body,p_actor,'pending')
 on conflict(request_key) do nothing returning id into mid;
 return mid;
end $$;
revoke all on function public.wa_receive(text,text,text,timestamptz,text,text,text,boolean),
 public.wa_reserve(uuid,text,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.wa_receive(text,text,text,timestamptz,text,text,text,boolean),
 public.wa_reserve(uuid,text,uuid,text,text,text) to service_role;
