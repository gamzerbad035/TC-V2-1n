"use client";
import { useState, useRef, useEffect } from "react";
import { SuggestedReplies } from "@/components/support/suggested-replies";
import useSWR from "swr";
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronRight,
  Copy,
  ImagePlus,
  MessageCircle,
  RefreshCw,
  Send,
  Settings2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { rejection } from "@/lib/whatsapp/errors";
import { phone } from "@/lib/platform-contact";
import {
  choices,
  intent,
  menu,
  responseFor,
  type Intent,
} from "@/lib/whatsapp/menu";
import { validPrices, type PlanPrices } from "@/lib/plan-prices";
type DeskOptions = { desk?: boolean; canReply?: boolean; canResolve?: boolean };
const callback = "https://coovantaos.com.ng/api/whatsapp/webhook";
const labels = {
  waiting: "Waiting",
  active: "In progress",
  bot: "Automated",
  resolved: "Resolved",
  stopped: "Opted out",
};
type Thread = {
  id: string;
  display_name: string;
  customer: string;
  state: keyof typeof labels;
  owner_id: string | null;
  owner_name: string | null;
  last_inbound: string;
  last_activity: string;
  preview: string;
};
type Message = {
  id: string;
  body: string;
  sender: string;
  created_at: string;
  delivery: string;
  meta_error_code?: number | null;
};
type Config = {
  verified: boolean;
  inbound: boolean;
  outbound: boolean;
  automatic: boolean;
};
type Inbox = { threads: Thread[]; me: string; more: boolean; config: Config };
const time = (d: string) =>
  new Date(d).toLocaleString("en-GB", {
    timeZone: "Africa/Lagos",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
const number = (id: string) => (/^\d+$/.test(id) ? "+" + id : id);
class ReplyRejected extends Error {}
async function request(url: string, input?: object) {
  const r = await fetch(url, {
    cache: "no-store",
    redirect: "manual",
    ...(input
      ? {
          method: "POST",
          ...(input instanceof FormData
            ? { body: input }
            : {
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(input),
              }),
        }
      : {}),
  });
  const data = await r.json().catch(() => null);
  if (r.status === 409 && data?.rejected === true)
    throw new ReplyRejected(data.error);
  if (!r.ok || !data)
    throw Error(
      data?.error ||
        "Connection lost. Reopen the console in a new tab and sign in again.",
    );
  return data;
}
const options = { refreshInterval: 15000, shouldRetryOnError: false };
function Setup({ config }: { config: Config }) {
  const [question, setQuestion] = useState("");
  const [topic, pick] = useState<Intent>("menu");
  const [sample, preview] = useState("");
  const [copy, setCopy] = useState("");
  const { data: prices } = useSWR<PlanPrices>(
    topic === "pricing" ? "/api/offers" : null,
    async (url) => {
      const data = await request(url);
      const p = Object.fromEntries(
        Object.entries(data.base).map(([k, v]) => [k, Number(v) / 100]),
      );
      if (!validPrices(p)) throw Error();
      return p;
    },
    { shouldRetryOnError: false },
  );
  const steps = [
    [
      "Connect your Meta app",
      "Select the existing CoovantaOS account in API Setup. Add the WhatsApp business account ID, phone number ID and app secret to the server.",
      config.inbound,
    ],
    [
      "Verify the webhook",
      "Use the callback below and the server’s verify token. Subscribe to messages and connect the app to your business account.",
      config.verified,
    ],
    [
      "Test incoming messages",
      "Add the messaging access token. Test a customer message and a manual response before enabling automated replies.",
      config.outbound,
    ],
  ] as const;
  const reply = responseFor(topic, prices, sample, "Amina");
  const greeting =
    reply && "followUp" in reply && reply.followUp ? reply : null;
  const list = greeting?.followUp?.payload.interactive ?? menu.interactive;
  return (
    <div className="grid overflow-hidden rounded-2xl border bg-white shadow-sm xl:grid-cols-[1fr_390px]">
      <section className="min-w-0 p-5 sm:p-8">
        <h2 className="text-lg font-semibold">Connect WhatsApp Business</h2>
        <p className="mt-1 text-sm text-slate-600">
          Keep credentials in Vercel. The indicators below reflect server
          settings only.
        </p>
        <ol className="my-6 space-y-5">
          {steps.map(([title, detail, ready], i) => (
            <li className="flex gap-3" key={title}>
              <span
                className={
                  "grid size-8 shrink-0 place-content-center rounded-full text-sm font-semibold " +
                  (ready
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-blue-50 text-blue-700")
                }
              >
                {ready ? <Check aria-label="Configured" size={16} /> : i + 1}
              </span>
              <div>
                <h3 className="font-medium">{title}</h3>
                <p className="mt-1 text-sm leading-6 text-slate-600">
                  {detail}
                </p>
              </div>
            </li>
          ))}
        </ol>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
          Callback URL
        </p>
        <div className="flex items-center gap-2 rounded-lg border bg-slate-50 p-3 text-sm">
          <code className="min-w-0 flex-1 break-all">{callback}</code>
          <button
            className="shrink-0 rounded-md p-2 hover:bg-white"
            aria-label="Copy callback URL"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(callback);
                setCopy("Copied");
              } catch {
                setCopy("Select and copy the URL above.");
              }
            }}
          >
            <Copy size={16} />
          </button>
        </div>
        <p role="status" className="mt-1 text-xs text-slate-600">
          {copy}
        </p>
        <details className="my-4 text-sm">
          <summary className="cursor-pointer font-medium text-slate-700">
            Server settings
          </summary>
          <p className="my-2 text-slate-600">
            Set these variables in Vercel Production, then redeploy. Use a
            separate random verify token and keep auto-replies off during
            testing.
          </p>
          <ul className="space-y-1 break-all font-mono text-xs">
            {[
              "WHATSAPP_PHONE_NUMBER_ID",
              "WHATSAPP_BUSINESS_ACCOUNT_ID",
              "META_APP_SECRET",
              "WHATSAPP_VERIFY_TOKEN",
              "WHATSAPP_ACCESS_TOKEN",
              "WHATSAPP_GRAPH_API_VERSION",
              "WHATSAPP_AUTOMATION_ENABLED",
            ].map((k) => (
              <li key={k}>{k}</li>
            ))}
          </ul>
        </details>
        <Button asChild>
          <a
            href="https://developers.facebook.com/apps/"
            target="_blank"
            rel="noopener noreferrer"
          >
            Open Meta apps <ArrowUpRight size={15} />
          </a>
        </Button>
      </section>
      <aside className="min-w-0 border-t bg-[#edf4f2] p-5 sm:p-8 xl:border-l xl:border-t-0">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-emerald-950">
            Assistant preview
          </h2>
          <span className="text-xs text-emerald-900">No messages sent</span>
        </div>
        <p className="mb-4 text-sm leading-6 text-emerald-950">
          Common questions get a prepared answer. AGENT, sensitive requests and
          unclear questions go to your team. While waiting, the customer can
          send MENU or START to resume automated help. Once you take a conversation,
          automated replies stay paused until you resolve it.
        </p>
        <form
          className="mb-4 space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            preview(question);
            pick(intent(question));
          }}
        >
          <label className="text-sm font-medium" htmlFor="preview-query">
            Try a customer question
          </label>
          <input
            id="preview-query"
            value={question}
            maxLength={300}
            autoComplete="off"
            onChange={(e) => {
              preview("");
              setQuestion(e.target.value);
              pick("menu");
            }}
            placeholder="Try Hello or How much is the Basic plan?"
            className="w-full rounded-lg border bg-white p-2 text-sm"
          />
          <Button type="submit" disabled={!question.trim()} size="sm">
            Preview reply
          </Button>
        </form>
        {greeting && (
          <div className="mb-3 rounded-xl rounded-tl-none bg-white p-2 text-sm shadow-sm">
            <img
              className="w-full rounded-lg"
              width={288}
              height={288}
              src="/images/whatsapp-welcome.jpg"
              alt="Welcome to CoovantaOS"
            />
            <p className="px-2 py-2">{greeting.body}</p>
          </div>
        )}
        {(topic === "menu" || topic === "start" || !sample) && (
          <div className="rounded-xl rounded-tl-none bg-white p-4 pb-0 text-sm shadow-sm">
            <p className="mb-2 font-semibold text-emerald-800">
              {list.header.text}
            </p>
            <p className="whitespace-pre-line leading-6">{list.body.text}</p>
            <p className="mt-2 text-xs text-slate-500">{list.footer.text}</p>
            <details key={sample} className="mt-3 divide-y border-t">
              <summary className="cursor-pointer list-none py-3 text-center font-semibold text-emerald-800">
                {list.action.button}
              </summary>
              {choices.map((c) => (
                <button
                  aria-pressed={topic === c.id}
                  key={c.id}
                  onClick={() => {
                    preview("");
                    setQuestion("");
                    pick(c.id);
                  }}
                  className="flex w-full items-center justify-between gap-2 py-3 text-left font-medium text-emerald-800 hover:underline aria-pressed:font-bold"
                >
                  {c.title}
                  <ChevronRight size={15} />
                </button>
              ))}
            </details>
          </div>
        )}
        {topic !== "menu" && topic !== "start" && (
          <p
            role="status"
            className="mt-3 whitespace-pre-wrap break-words rounded-xl rounded-tl-none bg-white p-4 text-sm leading-6 shadow-sm"
          >
            {reply?.body ??
              "Replies paused. The customer can send START to resume."}
          </p>
        )}
      </aside>
    </div>
  );
}
function Conversation({
  desk,
  canReply,
  canResolve,
  api,
  id,
  back,
  inbox,
  reload,
}: {
  api: string;
  desk: boolean;
  canReply: boolean;
  canResolve: boolean;
  id: string;
  back: () => void;
  inbox: Inbox;
  reload: () => void;
}) {
  const [cursor, page] = useState("");
  const url =
    api + "?id=" + id + (cursor ? "&before=" + encodeURIComponent(cursor) : "");
  const { data, error, mutate } = useSWR<{
    thread: Thread;
    messages: Message[];
    more: boolean;
  }>(url, request, options);
  const [draft, write] = useState(""),
    [notice, show] = useState(""),
    [busy, wait] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [photo, attach] = useState<File | null>(null);
  const [thumbnail, setThumbnail] = useState("");
  useEffect(() => {
    if (!photo) return;
    const src = URL.createObjectURL(photo);
    setThumbnail(src);
    return () => URL.revokeObjectURL(src);
  }, [photo]);
  function selectPhoto(file: File | null) {
    key.current = "";
    show("");
    attach(null);
    setThumbnail("");
    if (!file) return;
    if (
      !["image/jpeg", "image/png"].includes(file.type) ||
      !file.size ||
      file.size > 3000000
    )
      return show("Choose a JPEG or PNG up to 3 MB.");
    if (draft.length > 1024)
      return show(
        "Shorten your caption to 1,024 characters before attaching a photo.",
      );
    attach(file);
  }
  function updateDraft(value: string) {
    show("");
    write(value);
    key.current = "";
  }
  const key = useRef(""),
    list = useRef<HTMLDivElement>(null);
  const last = data?.messages.at(-1)?.id;
  useEffect(() => {
    if (!cursor && list.current)
      list.current.scrollTop = list.current.scrollHeight;
  }, [last, cursor]);
  async function act(action: string) {
    if (busy) return;
    wait(true);
    show("");
    try {
      if (action === "reply" && !key.current) key.current = crypto.randomUUID();
      if (action === "reply" && photo) {
        const form = new FormData();
        form.set("id", id);
        form.set("action", action);
        form.set("body", draft);
        form.set("key", key.current);
        form.set("image", photo);
        await request(api, form);
      } else
        await request(api, {
          id,
          action,
          ...(action === "reply" ? { body: draft, key: key.current } : {}),
        });
      if (action === "reply") {
        selectPhoto(null);
        write("");
        key.current = "";
        page("");
      }
    } catch (e) {
      // Only a definitive rejection releases the key for a deliberate retry.
      if (action === "reply" && e instanceof ReplyRejected) key.current = "";
      show(
        e instanceof Error
          ? e.message
          : "Check the conversation before retrying.",
      );
    } finally {
      void mutate();
      reload();
      wait(false);
    }
  }
  if (error || !data)
    return (
      <div className="p-5">
        <button onClick={back}>← Inbox</button>
        <p role="status" className="my-4">
          {error?.message || "Loading conversation…"}
        </p>
      </div>
    );
  const t = data.thread,
    own = t.state === "active" && !!inbox.me && t.owner_id === inbox.me;
  const closed = !(Date.parse(t.last_inbound) + 86400000 > Date.now());
  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b p-4">
        <div className="flex min-w-0 items-center gap-2">
          <button
            onClick={back}
            aria-label="Back to conversations"
            className="p-2 lg:hidden"
          >
            <ArrowLeft size={17} />
          </button>
          <div className="min-w-0">
            <p className="truncate font-semibold">{t.display_name}</p>
            <p className="truncate text-xs text-slate-500">
              {number(t.customer)} · {t.owner_name || labels[t.state]}
            </p>
          </div>
        </div>
        {own && canReply ? (
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => act("release")}
            >
              Return to queue
            </Button>
            {canResolve && (
              <Button size="sm" disabled={busy} onClick={() => act("resolve")}>
                Resolve
              </Button>
            )}
          </div>
        ) : !desk && t.owner_id && t.state === "active" ? (
          <Button size="sm" disabled={busy} onClick={() => act("takeover")}>
            Take over
          </Button>
        ) : canReply && !t.owner_id && t.state !== "stopped" ? (
          <Button size="sm" disabled={busy} onClick={() => act("take")}>
            Take conversation
          </Button>
        ) : null}
      </header>
      <div
        ref={list}
        className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-slate-50 p-4"
      >
        {data.more && (
          <button
            className="mx-auto block text-xs text-blue-700"
            onClick={() => page(data.messages[0].created_at)}
          >
            Older messages
          </button>
        )}
        {data.messages.map((m) => (
          <article
            key={m.id}
            className={
              "w-fit max-w-[90%] rounded-xl p-3 text-sm shadow-sm sm:max-w-[78%] " +
              (m.sender === "customer"
                ? "rounded-tl-none border bg-white"
                : "ml-auto rounded-tr-none bg-emerald-100")
            }
          >
            <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
              {m.body}
            </p>
            <p
              className={
                "mt-1 text-[11px] " +
                (["unknown", "failed"].includes(m.delivery)
                  ? "text-red-700"
                  : "text-slate-600")
              }
            >
              {m.sender === "assistant"
                ? "Assistant · "
                : m.sender === "agent"
                  ? "Team · "
                  : ""}
              {time(m.created_at)}
              {m.sender !== "customer" ? " · " + m.delivery : ""}
            </p>
            {m.delivery === "failed" &&
              m.meta_error_code &&
              notice !== rejection(m.meta_error_code) && (
                <p className="mt-1 max-w-sm text-xs text-red-800">
                  {rejection(m.meta_error_code)}
                </p>
              )}
          </article>
        ))}
        {cursor && (
          <button
            className="mx-auto block text-xs text-blue-700"
            onClick={() => page("")}
          >
            Latest messages
          </button>
        )}
      </div>
      {notice && (
        <p role="alert" className="p-3 text-sm text-red-700">
          {notice}
        </p>
      )}
      {own && canReply && !closed && inbox.config.outbound && !cursor ? (
        <form
          className="border-t p-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (draft.trim() || photo) void act("reply");
          }}
        >
          <SuggestedReplies
            audience="whatsapp"
            incoming={
              data.messages.findLast((m) => m.sender === "customer")?.body ?? ""
            }
            draft={draft}
            input={input}
            limit={photo ? 1024 : 4096}
            disabled={busy}
            onInsert={updateDraft}
          />
          {photo && (
            <div className="mb-2 flex items-center gap-3 rounded-lg border bg-slate-50 p-2 text-xs">
              {thumbnail && (
                <img
                  className="size-14 rounded object-contain"
                  src={thumbnail}
                  alt="Selected photo"
                />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{photo.name}</p>
                <p>{draft.length} / 1,024 characters</p>
              </div>
              <button
                type="button"
                className="p-1 text-red-700"
                disabled={busy}
                onClick={() => selectPhoto(null)}
              >
                Remove
              </button>
            </div>
          )}
          <div className="flex items-end gap-2">
            <input
              hidden
              ref={picker}
              type="file"
              accept="image/jpeg,image/png"
              disabled={busy}
              aria-label="Choose image"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) selectPhoto(file);
              }}
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              title="Attach photo · JPEG or PNG up to 3 MB"
              aria-label="Attach photo"
              disabled={busy}
              onClick={() => picker.current?.click()}
            >
              <ImagePlus size={17} />
            </Button>
            <textarea
              ref={input}
              aria-label="Message"
              placeholder={photo ? "Add a caption…" : "Write a reply…"}
              maxLength={photo ? 1024 : 4096}
              value={draft}
              disabled={busy}
              onChange={(e) => updateDraft(e.target.value)}
              className="min-w-0 flex-1 resize-none rounded-lg border p-3 text-sm"
              rows={2}
            />
            <Button disabled={(!photo && !draft.trim()) || busy} type="submit">
              <Send size={15} />
              Send
            </Button>
          </div>
        </form>
      ) : (
        <p className="border-t p-4 text-sm text-slate-600">
          {t.state === "stopped"
            ? "Opted out. The customer can send START to resume."
            : closed
              ? "The 24-hour reply window has closed. Wait for a new customer message."
              : cursor
                ? "Return to the latest messages to reply."
                : !inbox.config.outbound
                  ? "Connect Meta to send replies."
                  : t.owner_id
                    ? "Another team member is handling this conversation."
                    : !canReply
                      ? "You have view-only access."
                      : "Take this conversation to pause automation and reply."}
        </p>
      )}
    </div>
  );
}
export function WhatsAppInbox({
  desk = false,
  canReply = true,
  canResolve = true,
}: DeskOptions = {}) {
  const api = desk ? "/api/desk/whatsapp" : "/api/super_admin/whatsapp";
  const [setup, toggle] = useState<boolean | null>(null),
    [filter, select] = useState(""),
    [id, open] = useState(""),
    [cursor, page] = useState("");
  const { data, error, mutate, isValidating } = useSWR<Inbox>(
    api +
      "?state=" +
      filter +
      (cursor ? "&before=" + encodeURIComponent(cursor) : ""),
    request,
    options,
  );
  const settings = !desk && (setup ?? !data?.config.inbound);
  return (
    <div data-whatsapp-inbox="" className="mx-auto max-w-6xl text-slate-900">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="rounded-xl bg-emerald-100 p-3 text-emerald-800">
            <MessageCircle size={24} />
          </span>
          <div>
            <h1 className="text-xl font-semibold sm:text-2xl">
              WhatsApp inbox
            </h1>
            <p className="mt-1 text-xs text-slate-600">
              {phone} ·{" "}
              {data?.config.automatic
                ? "Auto-replies on"
                : data?.config.outbound
                  ? "Manual replies"
                  : "Setup pending"}
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            aria-label="Refresh inbox"
            onClick={() => mutate()}
          >
            <RefreshCw
              className={isValidating ? "animate-spin" : ""}
              size={15}
            />
          </Button>
          {!desk && (
            <Button variant="outline" onClick={() => toggle(!settings)}>
              <Settings2 size={15} />
              {settings ? "Inbox" : "Connection"}
            </Button>
          )}
        </div>
      </header>
      {error ? (
        <p role="alert" className="rounded-xl border bg-white p-6 text-sm">
          {error.message}
        </p>
      ) : !data ? (
        <p role="status">Loading inbox…</p>
      ) : settings ? (
        <Setup config={data.config} />
      ) : (
        <section className="grid h-[calc(100dvh-245px)] min-h-[460px] overflow-hidden rounded-2xl border bg-white shadow-sm lg:grid-cols-[320px_minmax(0,1fr)]">
          <aside
            className={
              (id ? "hidden lg:block " : "") + "min-w-0 overflow-auto border-r"
            }
          >
            <div className="sticky top-0 border-b bg-white p-3">
              <select
                className="w-full rounded-lg border bg-white p-2 text-sm"
                aria-label="Filter conversations"
                value={filter}
                onChange={(e) => {
                  select(e.target.value);
                  page("");
                  open("");
                }}
              >
                <option value="">All conversations</option>
                <option value="mine">Assigned to me</option>
                {Object.entries(labels).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            {!data.threads.length && (
              <p className="p-6 text-sm text-slate-500">
                No conversations here yet.
              </p>
            )}
            {data.threads.map((t) => (
              <button
                key={t.id}
                onClick={() => open(t.id)}
                aria-pressed={id === t.id}
                className="block w-full border-b p-4 text-left hover:bg-slate-50 aria-pressed:bg-blue-50"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-semibold">
                    {t.display_name}
                  </span>
                  <span className="shrink-0 text-[10px] text-slate-500">
                    {time(t.last_activity)}
                  </span>
                </div>
                <p className="my-1 truncate text-sm text-slate-500">
                  {t.preview}
                </p>
                <p
                  className={
                    "text-xs font-medium " +
                    (t.state === "waiting"
                      ? "text-amber-800"
                      : "text-emerald-800")
                  }
                >
                  {t.owner_name || labels[t.state]}
                </p>
              </button>
            ))}
            {data.more && (
              <Button
                variant="ghost"
                onClick={() => page(data.threads.at(-1)!.last_activity)}
              >
                Older conversations
              </Button>
            )}
            {cursor && (
              <Button variant="ghost" onClick={() => page("")}>
                Newest
              </Button>
            )}
          </aside>
          {id ? (
            <Conversation
              api={api}
              desk={desk}
              canReply={canReply}
              canResolve={canResolve}
              key={id}
              id={id}
              back={() => open("")}
              inbox={data}
              reload={() => void mutate()}
            />
          ) : (
            <div className="hidden place-content-center bg-slate-50 p-8 text-center lg:grid">
              <MessageCircle
                className="mx-auto mb-4 text-emerald-700"
                size={32}
              />
              <h2 className="font-semibold">Select a conversation</h2>
              <p className="mt-2 max-w-sm text-sm text-slate-600">
                Take a request to pause automated replies. Resolve it when
                you’re done.
              </p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
