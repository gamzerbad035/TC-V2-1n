"use client";
import { useApplicationPathname } from "@/components/auth/portal-host";
import { useCallback, useEffect, useRef, useState } from "react";

import Link from "next/link";
import {
  MessageCircle,
  X,
  Send,
  Headphones,
  CheckCircle2,
  Loader2,
  ArrowLeft,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { SuggestedReplies } from "./suggested-replies";
import { PublicHelp } from "./public-help";
import { notifySupport, useSupportAudio } from "./support-sound";
import { SUPPORT_QUESTIONS, newWaitingRequest } from "@/lib/support-policy";
import type { SupportPortal } from "@/lib/support-policy";
type Conversation = {
  id: string;
  organization?: { name: string; cooperative_id: string };
  requester_name: string;
  organization_id: string;
  status: string;
  assigned_name: string | null;
  assigned_id: string | null;
  last_message_at: string;
  created_at: string;
};
type Message = {
  id: number;
  sender_role: string;
  sender_name: string;
  body: string;
  created_at: string;
};
const portalPath = {
  platform: "super_admin",
  cooperative: "cooperative",
  member: "member",
  staff: "staff",
};
const pagePath = {
  platform: "/auth/super_admin/live-support",
  cooperative: "/auth/cooperative/live-support",
  staff: "/staff/live-support",
  member: "/member/live-support",
};
async function api(url: string, body?: unknown) {
  const r = await fetch(url, {
    cache: "no-store",
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const data = await r.json();
  if (!r.ok) throw Error(data.error || "Support could not be loaded.");
  return data;
}
export function LiveSupport({
  desk = false,
  canResolve = true,
  portal,
  inbox = false,
  compact = false,
}: {
  desk?: boolean;
  canResolve?: boolean;
  portal: SupportPortal;
  inbox?: boolean;
  compact?: boolean;
}) {
  const base = `/api/${desk ? "desk" : portalPath[portal]}/live-support?inbox=${inbox ? "1" : "0"}`;
  const [data, setData] = useState<any>(null),
    [selected, setSelected] = useState<string | null>(null),
    [detail, setDetail] = useState<any>(null);
  const [draft, setDraft] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [filter, setFilter] = useState(inbox ? "waiting" : ""),
    [search, setSearch] = useState("");
  const [older, setOlder] = useState<Message[]>([]),
    [hasOlder, setHasOlder] = useState(false);
  const resumed = useRef(false);
  const historyLoaded = useRef(false);
  const retry = useRef<{ text: string; id: string } | null>(null),
    input = useRef<HTMLTextAreaElement>(null),
    end = useRef<HTMLDivElement>(null),
    seq = useRef(0),
    seen = useRef<Map<string, string>>(new Map());
  const agent =
    portal === "platform" ||
    portal === "staff" ||
    (portal === "cooperative" && inbox);
  const load = useCallback(async () => {
    try {
      const list = await api(base + "&status=" + filter);
      if (!agent && !selected && !resumed.current) {
        resumed.current = true;
        const active = list.conversations.find(
          (c: Conversation) => c.status !== "resolved",
        );
        if (active) setSelected(active.id);
      }
      setData(list);
      setError("");
      for (const c of list.conversations as Conversation[]) {
        const prev = seen.current.get(c.id);
        if (
          agent &&
          prev &&
          prev !== c.last_message_at &&
          c.status !== "resolved"
        )
          toast.info(`New activity: ${c.requester_name}`);
        seen.current.set(c.id, c.last_message_at);
      }
    } catch (e) {
      setError((e as Error).message);
    }
  }, [base, filter, agent, selected]);
  const loadDetail = useCallback(async () => {
    if (!selected) return;
    const n = ++seq.current;
    try {
      const d = await api(base + "&id=" + selected);
      if (n === seq.current) {
        setDetail(d);
        if (!historyLoaded.current) setHasOlder(d.hasOlder);
        setError("");
      }
    } catch (e) {
      if (n === seq.current) setError((e as Error).message);
    }
  }, [base, selected]);
  useEffect(() => {
    void load();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 5000);
    return () => clearInterval(timer);
  }, [load]);
  useEffect(() => {
    setDetail(null);
    setOlder([]);
    historyLoaded.current = false;
    setDraft("");
    retry.current = null;
    void loadDetail();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void loadDetail();
    }, 3000);
    return () => {
      ++seq.current;
      clearInterval(timer);
    };
  }, [loadDetail]);
  const count = detail?.messages?.at(-1)?.id;
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [count, selected]);
  async function action(action: string, extra: Record<string, unknown> = {}) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const d = await api(base, {
        action,
        ...(selected ? { id: selected } : {}),
        ...extra,
      });
      if (action === "start") setSelected(d.result.id);
      await Promise.all([load(), loadDetail()]);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function send(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || busy || (agent && !assigned)) return;
    if (retry.current?.text !== text)
      retry.current = { text, id: crypto.randomUUID() };
    if (await action("message", { body: text, clientId: retry.current.id })) {
      setDraft("");
      retry.current = null;
    }
  }
  async function history() {
    try {
      const first = older[0]?.id || detail?.messages?.[0]?.id;
      if (!first) return;
      const d = await api(base + "&id=" + selected + "&before=" + first);
      historyLoaded.current = true;
      setOlder((p) => [...d.messages, ...p]);
      setHasOlder(d.hasOlder);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const conversation = detail?.conversation as Conversation | undefined;
  const messages = [...older, ...(detail?.messages || [])].filter(
    (m, i, all) => all.findIndex((x) => x.id === m.id) === i,
  );
  const assigned =
    !!data?.actor?.id &&
    conversation?.id === selected &&
    conversation?.status === "active" &&
    conversation?.assigned_id === data.actor.id;
  const list = (data?.conversations || []).filter((c: Conversation) =>
    `${c.requester_name} ${c.id} ${c.organization?.name || ""} ${c.organization?.cooperative_id || ""}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  return (
    <section
      className={`overflow-hidden rounded-2xl border bg-white text-slate-900 shadow-sm ${compact ? "" : "min-h-[650px]"}`}
      aria-label="Live support"
    >
      <header className="flex items-center justify-between gap-3 border-b bg-slate-950 px-5 py-4 text-white">
        <div className="flex gap-3 items-center">
          <Headphones className="h-5 w-5 text-emerald-300" />
          <div>
            <h2 className="font-semibold">
              {agent
                ? "Support inbox"
                : portal === "member"
                  ? "Your cooperative support"
                  : "CoovantaOS live help"}
            </h2>
            <p className="text-xs text-slate-300">
              {agent
                ? `${data?.waiting || 0} waiting · Conversations & history`
                : "A little help, whenever you need it"}
            </p>
          </div>
        </div>
        {agent && (
          <span className="rounded-full bg-white/10 px-3 py-1 text-xs">
            {data?.actor?.name || "Support team"}
          </span>
        )}
      </header>
      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          {error}
          <button
            className="underline"
            onClick={() => {
              void load();
              void loadDetail();
            }}
          >
            Retry
          </button>
        </div>
      )}
      <div className={`grid ${compact ? "" : "md:grid-cols-[300px_1fr]"}`}>
        {(!compact || !selected) && (
          <aside
            className={`border-r bg-slate-50 p-4 ${selected ? "hidden md:block" : ""}`}
          >
            {agent ? (
              <>
                <div className="relative mb-3">
                  <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <input
                    aria-label="Search conversations"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search name, Cooperative ID or chat ID"
                    className="w-full rounded-lg border bg-white py-2 pl-9 pr-2 text-sm"
                  />
                </div>
                <select
                  aria-label="Conversation status"
                  className="mb-4 w-full rounded-lg border p-2 text-sm"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                >
                  <option value="">All conversations</option>
                  <option value="waiting">Waiting for an agent</option>
                  <option value="active">With an agent</option>
                  <option value="assistant">Quick help</option>
                  <option value="resolved">Resolved</option>
                </select>
              </>
            ) : (
              <Button
                className="mb-4 w-full"
                disabled={
                  busy ||
                  data?.conversations?.some(
                    (c: Conversation) => c.status !== "resolved",
                  )
                }
                onClick={() => void action("start")}
              >
                Start a conversation
              </Button>
            )}
            <div className="max-h-[480px] overflow-y-auto space-y-2">
              {!data ? (
                <p className="p-3 text-sm text-slate-500">
                  Loading conversations…
                </p>
              ) : list.length === 0 ? (
                <p className="p-3 text-sm text-slate-500">
                  {agent
                    ? "No conversations in this queue."
                    : "Your conversations will appear here."}
                </p>
              ) : (
                list.map((c: Conversation) => (
                  <button
                    key={c.id}
                    onClick={() => setSelected(c.id)}
                    className={`w-full rounded-xl border p-3 text-left transition hover:border-emerald-400 ${c.id === selected ? "border-emerald-400 bg-emerald-50" : "border-slate-200 bg-white"}`}
                  >
                    <span className="block truncate font-medium text-sm">
                      {agent
                        ? c.organization?.name || c.requester_name
                        : "Support conversation"}
                    </span>
                    {agent && (
                      <span className="block text-xs text-slate-500">
                        {c.requester_name} {c.organization?.cooperative_id}
                      </span>
                    )}
                    <span className="mt-1 block text-xs capitalize text-slate-600">
                      {c.status === "assistant" ? "Quick help" : c.status} ·{" "}
                      {c.assigned_name || "Support team"}
                    </span>
                    <span className="mt-2 block text-[11px] text-slate-400">
                      {new Date(c.last_message_at).toLocaleString()}
                    </span>
                  </button>
                ))
              )}
            </div>
            {data?.conversations?.length === 100 && (
              <p className="mt-3 text-xs text-slate-500">
                Showing the latest 100 in this view. Use the status filter to
                narrow the queue.
              </p>
            )}
          </aside>
        )}
        <div className="flex min-w-0 flex-col">
          {!selected ? (
            <div className="flex min-h-[400px] flex-col items-center justify-center gap-3 p-8 text-center">
              <MessageCircle className="h-10 w-10 text-emerald-600" />
              <h3 className="font-semibold">
                {agent
                  ? "Every conversation, in one place"
                  : "Hello, how can we help?"}
              </h3>
              <p className="max-w-sm text-sm text-slate-500">
                {agent
                  ? "Select a conversation to review its history, connect an agent and reply."
                  : "Send a message to get started. Your conversation stays here when you return."}
              </p>
              {!agent && (
                <Button disabled={busy} onClick={() => void action("start")}>
                  Chat with support
                </Button>
              )}
            </div>
          ) : !detail ? (
            <div className="grid min-h-[400px] place-items-center">
              <Loader2
                className="animate-spin h-6 w-6"
                aria-label="Loading conversation"
              />
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
                <div className="min-w-0">
                  <button
                    className="mb-1 flex gap-1 items-center text-xs text-slate-500"
                    onClick={() => setSelected(null)}
                  >
                    <ArrowLeft className="h-3 w-3" />
                    Conversations
                  </button>
                  <p className="truncate text-sm font-semibold">
                    {agent
                      ? conversation?.requester_name
                      : conversation?.assigned_name || "Support team"}
                  </p>
                  <p className="text-xs text-slate-500">
                    {conversation?.status === "active"
                      ? `Connected with ${conversation.assigned_name}`
                      : conversation?.status === "assistant"
                        ? "Quick help · You can request an agent"
                        : conversation?.status === "resolved"
                          ? "Resolved"
                          : "Waiting for an agent · Replies are saved here"}
                  </p>
                  <p className="text-[10px] text-slate-400">
                    #{selected.slice(0, 8)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {agent && conversation?.status !== "resolved" && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => void action("claim")}
                      >
                        {conversation?.assigned_id === data?.actor?.id
                          ? "Connected"
                          : "Join chat"}
                      </Button>
                      {!desk && portal !== "staff" && (
                        <select
                          aria-label="Assign support agent"
                          className="max-w-[180px] rounded-md border p-2 text-xs"
                          disabled={busy}
                          value={conversation?.assigned_id || ""}
                          onChange={(e) =>
                            void action("assign", { targetId: e.target.value })
                          }
                        >
                          <option value="" disabled>
                            Assign agent
                          </option>
                          {(data?.agents || []).map((a: any) => (
                            <option key={a.id} value={a.id}>
                              {a.name}
                            </option>
                          ))}
                        </select>
                      )}
                      {canResolve &&
                        (!desk ||
                          conversation?.assigned_id === data?.actor?.id) && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() => void action("resolve")}
                          >
                            <CheckCircle2 className="mr-1 h-3 w-3" />
                            Resolve
                          </Button>
                        )}
                    </>
                  )}
                  {!agent && conversation?.status === "assistant" && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => void action("handoff")}
                    >
                      Speak to an agent
                    </Button>
                  )}
                </div>
              </div>
              <div
                role="log"
                aria-label="Conversation messages"
                aria-live="polite"
                className={`${compact ? "h-[300px]" : "h-[390px]"} overflow-y-auto bg-slate-50/70 p-4 space-y-4`}
              >
                {hasOlder && (
                  <button
                    className="block mx-auto text-xs underline"
                    onClick={() => void history()}
                  >
                    Load earlier messages
                  </button>
                )}
                {messages.map((m: Message) =>
                  m.sender_role === "system" ? (
                    <p
                      key={m.id}
                      className="mx-auto max-w-md text-center text-xs text-slate-500"
                    >
                      {m.body}
                    </p>
                  ) : (
                    <div
                      key={m.id}
                      className={`flex ${m.sender_role === (agent ? "agent" : "requester") ? "justify-end" : "justify-start"}`}
                    >
                      <div
                        className={`max-w-[88%] rounded-2xl px-4 py-3 ${m.sender_role === (agent ? "agent" : "requester") ? "bg-emerald-700 text-white" : "border bg-white"}`}
                      >
                        <p className="mb-1 text-[11px] font-semibold opacity-75">
                          {m.sender_name}
                          {m.sender_role === "assistant"
                            ? " · Automated reply"
                            : ""}
                        </p>
                        <p className="whitespace-pre-wrap break-words text-sm">
                          {m.body}
                        </p>
                        <time className="mt-2 block text-[10px] opacity-60">
                          {new Date(m.created_at).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </time>
                      </div>
                    </div>
                  ),
                )}
                <div ref={end} />
              </div>
              {!agent && conversation?.status === "assistant" && (
                <div
                  className="flex flex-wrap gap-2 border-t bg-white px-4 py-3"
                  aria-label="Common support questions"
                >
                  {SUPPORT_QUESTIONS.map((item) => (
                    <button
                      key={item.question}
                      disabled={busy}
                      className="rounded-full border border-emerald-200 px-3 py-2 text-left text-xs text-emerald-800 hover:bg-emerald-50 disabled:opacity-50"
                      onClick={() =>
                        void action("message", {
                          body: item.question,
                          clientId: crypto.randomUUID(),
                        })
                      }
                    >
                      {item.question}
                    </button>
                  ))}
                </div>
              )}
              {conversation?.status === "resolved" ? (
                <div className="p-4 text-center text-sm text-slate-500">
                  This conversation is resolved.{" "}
                  {!agent && (
                    <button
                      className="font-medium text-emerald-700 underline"
                      onClick={() => {
                        setSelected(null);
                        void action("start");
                      }}
                    >
                      Start a new conversation
                    </button>
                  )}
                </div>
              ) : (
                <form onSubmit={send} className="border-t bg-white p-3">
                  {agent && assigned && (
                    <SuggestedReplies
                      key={selected}
                      audience={
                        portal === "platform" ? "cooperative" : "member"
                      }
                      incoming={
                        messages.findLast(
                          (m: Message) => m.sender_role === "requester",
                        )?.body ?? ""
                      }
                      draft={draft}
                      input={input}
                      limit={4000}
                      disabled={busy}
                      onInsert={setDraft}
                    />
                  )}
                  <div className="flex items-end gap-2">
                    <textarea
                      ref={input}
                      aria-label="Your message"
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      maxLength={4000}
                      rows={2}
                      disabled={busy || (agent && !assigned)}
                      placeholder={
                        agent && !assigned
                          ? "Join this chat to reply…"
                          : "Write your message…"
                      }
                      className="min-w-0 flex-1 resize-none rounded-xl border bg-slate-50 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                    <Button
                      type="submit"
                      aria-label="Send message"
                      disabled={busy || !draft.trim() || (agent && !assigned)}
                      className="h-11 w-11 bg-emerald-700"
                    >
                      {busy ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Send className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                  <p className="mt-2 text-[10px] text-slate-400">
                    Keep passwords, verification codes and payment credentials
                    private.
                  </p>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
export function SupportLauncher() {
  const path = useApplicationPathname();
  const [open, setOpen] = useState(false),
    [access, setAccess] = useState<{
      portal: SupportPortal;
      agent: boolean;
    } | null>(null),
    [waiting, setWaiting] = useState(0);
  const portal: SupportPortal | null = path.startsWith("/auth/super_admin")
    ? "platform"
    : path.startsWith("/auth/cooperative")
      ? "cooperative"
      : path.startsWith("/member/")
        ? "member"
        : path.startsWith("/staff/")
          ? "staff"
          : null;
  const authPage =
    /login|signup|register|password|account-action|verify|mfa/.test(path);
  const hidden = authPage || path.includes("live-support");
  const monitor = portal === "platform" && !authPage;
  const skip = hidden && !monitor;
  useSupportAudio(monitor);
  useEffect(() => {
    setOpen(false);
    setAccess(null);
    if (!portal || skip) return;
    let alive = true;
    let previous = -1,
      busy = false;
    let previousIds: Set<string> | null = null;
    async function poll() {
      if (busy || (!monitor && document.visibilityState !== "visible")) return;
      busy = true;
      try {
        const d = await api(
          `/api/${portalPath[portal!]}/live-support?inbox=1&summary=1`,
        );
        if (!alive) return;
        setAccess({
          portal: portal!,
          agent: portal === "cooperative" ? false : d.scope.agent,
        });
        setWaiting(d.waiting);
        const ids: string[] = d.waitingIds ?? [];
        const fresh =
          monitor && d.scope.agent
            ? newWaitingRequest(previousIds, ids)
            : undefined;
        previousIds = new Set(ids);
        if (fresh) notifySupport(fresh);
        if (
          fresh ||
          (!monitor && d.scope.agent && previous >= 0 && d.waiting > previous)
        )
          toast.info("A new support conversation is waiting.", {
            action: {
              label: "Open inbox",
              onClick: () => {
                window.location.href = pagePath[portal!];
              },
            },
          });
        previous = d.waiting;
      } catch {
        if (alive) setAccess(null);
      } finally {
        busy = false;
      }
    }
    void poll();
    const timer = setInterval(() => void poll(), 10000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [portal, skip, monitor]);
  // Registration provides inline help so a floating button never covers a field.
  if (
    [
      "/auth/login",
      "/staff/login",
      "/member/login",
      "/find-cooperative",
      "/contact",
    ].includes(path) ||
    path === "/auth/register-org" ||
    path === "/auth/registration-status"
  )
    return null;
  // Public help has no dependency on authenticated support endpoints.
  if (
    !portal ||
    (/login|signup|register|password|account-action|verify|mfa/.test(path) &&
      !path.includes("live-support"))
  )
    return <PublicHelp key={path} />;
  if (!access || hidden) return null;
  return (
    <div
      data-help-overlay=""
      className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3"
    >
      {open && (
        <div className="w-[min(420px,calc(100vw-32px))] max-h-[85vh] overflow-y-auto rounded-2xl shadow-2xl">
          <LiveSupport portal={access.portal} compact />
        </div>
      )}
      {access.agent ? (
        <Link
          href={pagePath[access.portal]}
          className="flex items-center gap-2 rounded-full bg-slate-950 px-5 py-3 text-sm font-semibold text-white shadow-lg"
        >
          <Headphones className="h-5 w-5" />
          Support inbox
          {waiting > 0 && (
            <span className="rounded-full bg-emerald-400 px-2 text-slate-950">
              {waiting}
            </span>
          )}
        </Link>
      ) : (
        <button
          aria-label={open ? "Close live help" : "Open live help"}
          aria-expanded={open}
          onClick={() => setOpen((p) => !p)}
          className="flex items-center gap-2 rounded-full bg-emerald-700 px-5 py-3 text-sm font-semibold text-white shadow-lg"
        >
          {open ? (
            <X className="h-5 w-5" />
          ) : (
            <MessageCircle className="h-5 w-5" />
          )}
          {open ? "Close" : "Live help"}
        </button>
      )}
      {access.portal === "cooperative" && (
        <Link
          className="rounded-full border bg-white px-4 py-2 text-xs shadow"
          href={pagePath.cooperative}
        >
          Member support inbox{waiting > 0 ? ` (${waiting})` : ""}
        </Link>
      )}
    </div>
  );
}
