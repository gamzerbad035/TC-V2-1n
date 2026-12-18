-- Retain only the sender from the latest signed event on this line and thread.
-- The scoped ID stays the conversation key, including for opt-outs and handoff.
alter table public.wa_threads add column reply_phone text
 check (reply_phone ~ '^[0-9]{6,16}$');
alter table public.wa_messages add column meta_error_code integer
 check (meta_error_code between 1 and 99999999);

-- The default permits old webhook instances to continue calling with eight arguments.
drop function public.wa_receive(text,text,text,timestamptz,text,text,text,boolean);
create function public.wa_receive(p_line text,p_customer text,p_name text,p_time timestamptz,
 p_wamid text,p_body text,p_intent text,p_auto boolean, p_reply_phone text default null)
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
 reply_phone=case when p_time>=t.last_inbound then p_reply_phone else t.reply_phone end,
 last_inbound=greatest(last_inbound,p_time),last_activity=clock_timestamp(),preview=left(p_body,140),
 owner_id=case when next_state='active' then owner_id end,
 owner_name=case when next_state='active' then owner_name end where id=t.id;
 if should_reply then return jsonb_build_object('thread',t.id,'state',next_state); end if;
 return null;
end $$;
revoke all on function public.wa_receive(text,text,text,timestamptz,text,text,text,boolean,text) from public,anon,authenticated;
grant execute on function public.wa_receive(text,text,text,timestamptz,text,text,text,boolean,text) to service_role;
