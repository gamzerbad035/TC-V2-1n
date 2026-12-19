"use client";
import { useState } from "react";
import useSWR from "swr";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  ticketRef,
  priorities,
  sources,
  statuses,
  type Right,
} from "@/lib/desk/policy";
import { call, card, field, tab, Notice, date, useAction } from "./common";
type Ticket = {
  id: number;
  subject: string;
  details: string;
  mailbox: string | null;
  customer: string | null;
  source: string;
  status: string;
  priority: string;
  assignee: string | null;
  updated_at: string;
};
type Team = { id: string; name: string; boxes: string[] }[];
const options = { refreshInterval: 30000, shouldRetryOnError: false };
export function Tickets({
  api,
  owner = false,
  me,
  canResolve,
  query = "",
  initial = 0,
}: {
  initial?: number;
  query?: string;
  api: string;
  owner?: boolean;
  me: string;
  canResolve: boolean;
}) {
  const [id, select] = useState(initial),
    [box, setBox] = useState(""),
    [state, setState] = useState(""),
    [q, search] = useState(initial ? ticketRef(initial) : query),
    [offset, page] = useState(0);
  const url = api + "?section=tickets";
  const { data, error, mutate } = useSWR<{
    tickets: Ticket[];
    boxes: string[];
    canReply: boolean;
    team: Team;
    count: number;
  }>(
    url + "&offset=" + offset + "&" + new URLSearchParams({ box, state, q }),
    call,
    options,
  );
  const { busy, run } = useAction();
  if (error)
    return (
      <div>
        <Notice error={error} />
        <Button
          onClick={() => {
            search("");
            setBox("");
            setState("");
            void mutate();
          }}
        >
          Reset filters
        </Button>
      </div>
    );
  if (!data) return <Notice />;
  const current = data.tickets.find((t) => t.id === id);
  return (
    <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)] items-start">
      <section className={card}>
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Tickets · {data.count}</h2>
          <Button size="sm" onClick={() => select(-1)}>
            New ticket
          </Button>
        </div>
        <form
          className="mt-4 space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            search(
              String(new FormData(e.currentTarget).get("search") || "").trim(),
            );
            page(0);
            select(0);
          }}
        >
          <div className="flex gap-1">
            <input
              className={field}
              aria-label="Find tickets"
              name="search"
              defaultValue={q}
              maxLength={100}
              placeholder="Ticket ID, email or subject"
            />
            <Button variant="outline">Find</Button>
          </div>
          <div className="flex gap-2">
            <select
              className={field}
              aria-label="Channel"
              value={box}
              onChange={(e) => {
                setBox(e.target.value);
                page(0);
                select(0);
              }}
            >
              <option value="">All channels</option>
              {data.boxes.length > 0 && (
                <option value="email">All email</option>
              )}
              {data.boxes.map((x) => (
                <option key={x} value={x}>
                  {x}@
                </option>
              ))}
            </select>
            <select
              className={field}
              aria-label="Ticket status"
              value={state}
              onChange={(e) => {
                setState(e.target.value);
                page(0);
                select(0);
              }}
            >
              <option value="">All tickets</option>
              <option value="open">Open</option>
              {!owner && <option value="mine">Assigned to me</option>}
              <option value="closed">Closed / resolved</option>
            </select>
          </div>
          {(box || q || state) && (
            <button
              type="button"
              className="text-xs font-medium text-blue-700"
              onClick={() => {
                search("");
                page(0);
                setBox("");
                setState("");
                select(0);
              }}
            >
              Clear filters
            </button>
          )}
        </form>
        {!data.tickets.length && (
          <p className="mt-5 text-sm text-slate-500">No matching tickets.</p>
        )}
        <div className="mt-3 max-h-[60dvh] divide-y overflow-auto">
          {data.tickets.map((t) => (
            <button
              key={t.id}
              className="block w-full rounded-lg p-3 text-left text-sm hover:bg-slate-50 aria-pressed:bg-blue-50"
              aria-pressed={t.id === id}
              onClick={() => select(t.id)}
            >
              <span className="text-xs text-slate-500">
                {ticketRef(t.id)} · {t.mailbox ? t.mailbox + "@" : t.source}
              </span>
              <strong className="my-1 block break-words">{t.subject}</strong>
              <span
                className={
                  t.priority === "Urgent" || t.status === "Escalated"
                    ? "text-red-700"
                    : "text-blue-700"
                }
              >
                {t.status} · {t.priority}
              </span>
              <span className="mt-1 block text-xs text-slate-500">
                {t.status === "Escalated"
                  ? "Platform owner"
                  : data.team.find((a) => a.id === t.assignee)?.name ||
                    "Unassigned"}
              </span>
            </button>
          ))}
        </div>
        <div className="mt-2 flex justify-between">
          {offset > 0 && (
            <button className={tab} onClick={() => page(offset - 50)}>
              Newer
            </button>
          )}
          {offset + 50 < data.count && (
            <button className={tab} onClick={() => page(offset + 50)}>
              Older
            </button>
          )}
        </div>
      </section>
      <section className={card + " space-y-4 text-sm"}>
        {current ? (
          <TicketView
            key={current.id}
            canReply={data.canReply}
            t={current}
            url={url}
            owner={owner}
            me={me}
            canResolve={canResolve}
            team={data.team.filter(
              (x) => !current.mailbox || x.boxes.includes(current.mailbox),
            )}
            reload={() => mutate()}
          />
        ) : id < 0 ? (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              const f = Object.fromEntries(new FormData(e.currentTarget));
              void run(async () => {
                const r = await call(url, { ...f, action: "create" });
                page(0);
                await mutate();
                select(r.id);
                toast.success("Ticket created");
              });
            }}
          >
            <h2 className="text-lg font-semibold">Log an issue</h2>
            <p className="text-slate-500">
              Visible to officers with ticket access. Leave out credentials and
              financial details.
            </p>
            <label className="block">
              Subject
              <input
                className={field}
                name="subject"
                minLength={3}
                maxLength={130}
                required
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label>
                Channel
                <select name="source" className={field}>
                  {sources.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              <label>
                Priority
                <select name="priority" className={field}>
                  {priorities.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block">
              Issue and reference
              <textarea
                rows={5}
                name="details"
                minLength={3}
                maxLength={3000}
                required
                className={field}
              />
            </label>
            <Button disabled={busy}>Create ticket</Button>
          </form>
        ) : (
          <p>Select a ticket to view its history or log a new issue.</p>
        )}
      </section>
    </div>
  );
}
function TicketView({
  t,
  url,
  owner,
  me,
  canResolve,
  team,
  canReply,
  reload,
}: {
  t: Ticket;
  url: string;
  owner: boolean;
  me: string;
  canResolve: boolean;
  team: Team;
  canReply: boolean;
  reload: () => Promise<unknown>;
}) {
  const [before, older] = useState("");
  const { data, error, mutate } = useSWR(
    url + "&id=" + t.id + "&before=" + encodeURIComponent(before),
    call,
    options,
  );
  const { busy, run } = useAction();
  const mine = t.assignee === me;
  const open = !["Resolved", "Closed", "Escalated"].includes(t.status);
  function change(
    status: string,
    assignee: string | null,
    priority = t.priority,
  ) {
    void run(async () => {
      await call(url, {
        action: "change",
        id: t.id,
        updated_at: t.updated_at,
        status,
        assignee,
        priority,
      });
      await reload();
      toast.success("Ticket updated");
    });
  }
  return (
    <>
      <p className="text-xs text-slate-500">
        {ticketRef(t.id)} · {date(t.updated_at)} WAT · {t.status}
      </p>
      <h2 className="break-words text-xl font-semibold">{t.subject}</h2>
      {t.mailbox ? (
        <div className="space-y-3">
          <p className="break-all text-slate-600">
            {t.customer} → {t.mailbox}@coovantaos.com.ng
          </p>
          <div className="flex flex-wrap gap-3 text-xs text-blue-700">
            {data?.older && (
              <button onClick={() => older(data.older)}>
                Earlier messages
              </button>
            )}
            {before && (
              <button onClick={() => older("")}>Latest messages</button>
            )}
            <button onClick={() => void mutate()}>Refresh messages</button>
          </div>
          {!data && <Notice error={error} />}
          <div
            className="max-h-[48dvh] space-y-3 overflow-auto"
            key={before}
            ref={(el) => {
              if (el && el.dataset.last !== data?.letters?.at(-1)?.id) {
                el.scrollTop = el.scrollHeight;
                el.dataset.last = data?.letters?.at(-1)?.id;
              }
            }}
          >
            {data?.letters?.map(
              (m: {
                id: string;
                direction: string;
                delivery: string;
                body: string;
                created_at: string;
                author: string;
              }) => (
                <article
                  key={m.id}
                  className={
                    "rounded-2xl p-4 " +
                    (m.direction === "in"
                      ? "mr-3 bg-slate-50"
                      : "ml-3 bg-blue-50")
                  }
                >
                  <p className="mb-2 text-xs text-slate-600">
                    <strong>{m.author || "Customer"}</strong> ·{" "}
                    {date(m.created_at)} WAT{" "}
                    {m.delivery && (
                      <span
                        className={
                          m.delivery === "unconfirmed" ? "text-red-700" : ""
                        }
                      >
                        {" "}
                        · {m.delivery}
                      </span>
                    )}
                  </p>
                  <p className="whitespace-pre-wrap [overflow-wrap:anywhere] leading-relaxed">
                    {m.body ||
                      "Message text unavailable. Refresh messages or check Resend."}
                  </p>
                </article>
              ),
            )}
          </div>
          {!before &&
            canReply &&
            (owner || mine) &&
            !["Closed", "Resolved"].includes(t.status) &&
            (owner || open) && (
              <form
                className="space-y-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = e.currentTarget;
                  const body = String(new FormData(f).get("body") || "").trim();
                  if (!body) return;
                  void run(async () => {
                    try {
                      await call(url, {
                        action: "reply",
                        id: t.id,
                        updated_at: t.updated_at,
                        body,
                      });
                      f.reset();
                      toast.success("Reply accepted by Resend");
                    } finally {
                      await Promise.all([mutate(), reload()]);
                    }
                  });
                }}
              >
                <label className="block font-semibold">
                  Reply to customer
                  <textarea
                    name="body"
                    className={field + " mt-2 font-normal"}
                    rows={4}
                    required
                    maxLength={8000}
                    placeholder="Write your email reply…"
                  />
                </label>
                <Button disabled={busy}>Send from {t.mailbox}@</Button>
              </form>
            )}
          {!owner && canReply && open && !t.assignee && (
            <p className="text-slate-500">
              Take this ticket to reply to the customer.
            </p>
          )}
        </div>
      ) : (
        <p className="whitespace-pre-wrap break-words leading-6">{t.details}</p>
      )}
      {((owner && !["Closed", "Resolved"].includes(t.status)) ||
        (!owner &&
          mine &&
          canResolve &&
          (open || t.status === "Resolved"))) && (
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => change("Closed", t.assignee)}
        >
          Close ticket
        </Button>
      )}
      {owner && ["Closed", "Resolved"].includes(t.status) && (
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => change("New", null)}
        >
          Reopen ticket
        </Button>
      )}
      {owner ? (
        <form
          key={t.updated_at}
          className="grid gap-2 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            change(
              f.get("who") &&
                ["New", "Escalated"].includes(String(f.get("status")))
                ? "Assigned"
                : String(f.get("status")),
              String(f.get("who")) || null,
              String(f.get("priority")),
            );
          }}
        >
          <label>
            Assigned officer
            <select
              className={field}
              name="who"
              defaultValue={t.assignee || ""}
            >
              <option value="">Unassigned</option>
              {team.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Status
            <select name="status" className={field} defaultValue={t.status}>
              {statuses.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            Priority
            <select name="priority" className={field} defaultValue={t.priority}>
              {priorities.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <Button disabled={busy} className="self-end">
            Update ticket
          </Button>
        </form>
      ) : (
        open &&
        (!t.assignee || mine) && (
          <div className="flex flex-wrap gap-2">
            {(!mine || t.status !== "In progress") && (
              <Button disabled={busy} onClick={() => change("In progress", me)}>
                Take ticket
              </Button>
            )}
            {mine && (
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => change("Awaiting customer", me)}
              >
                Awaiting customer
              </Button>
            )}
            {mine && canResolve && (
              <Button disabled={busy} onClick={() => change("Resolved", me)}>
                Resolve
              </Button>
            )}
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => change("Escalated", null)}
            >
              Escalate to owner
            </Button>
          </div>
        )
      )}
      <h3 className="border-t pt-4 font-semibold">Internal notes</h3>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = e.currentTarget,
            body = new FormData(f).get("note");
          void run(async () => {
            await call(url, { action: "note", id: t.id, body });
            f.reset();
            await mutate();
          });
        }}
      >
        <textarea
          className={field}
          name="note"
          placeholder="Only your team sees this note"
          required
          maxLength={2000}
        />
        <Button disabled={busy} variant="outline" className="mt-2">
          Add note
        </Button>
      </form>
      {error && <Notice error={error} />}
      {data?.notes.map(
        (n: {
          id: number;
          body: string;
          author: string;
          created_at: string;
        }) => (
          <div key={n.id} className="rounded-lg bg-slate-50 p-3">
            <strong>{n.author}</strong> · {date(n.created_at)}
            <p className="mt-1 whitespace-pre-wrap break-words">{n.body}</p>
          </div>
        ),
      )}
    </>
  );
}
type Item = { id: string; email: string; subject: string; created_at: string };
export function Mail({
  api,
  receiving,
  owner = false,
  permissions: p,
}: {
  api: string;
  permissions: Right[];
  receiving: boolean;
  owner?: boolean;
}) {
  const [c, set] = useState(p.includes("support") ? "support" : "enquiry"),
    [web, toggle] = useState(true);
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <select
          className={field + " max-w-xs"}
          aria-label="Mailbox"
          value={c}
          onChange={(e) => set(e.target.value)}
        >
          {(["support", "enquiry"] as const)
            .filter((k) => p.includes(k))
            .map((k) => (
              <option key={k} value={k}>
                {k}@coovantaos.com.ng
              </option>
            ))}
        </select>
        <button className={tab} aria-pressed={web} onClick={() => toggle(true)}>
          Website messages
        </button>
        {receiving ? (
          <button
            className={tab}
            aria-pressed={!web}
            onClick={() => toggle(false)}
          >
            Direct email
          </button>
        ) : owner ? (
          <a
            href={"https://resend.com/inboxes/" + c + "@coovantaos.com.ng"}
            target="_blank"
            rel="noreferrer"
            className="text-sm font-medium text-blue-700"
          >
            Open direct email in Resend ↗
          </a>
        ) : (
          <span className="text-xs text-slate-500">
            Direct email appears under Tickets with ticket and mailbox
            permissions.
          </span>
        )}
      </div>
      <Mailbox
        key={c + web}
        url={
          api +
          "?section=mail&channel=" +
          c +
          "&source=" +
          (web ? "website" : "direct")
        }
        canReply={p.includes("email_reply")}
      />
    </section>
  );
}
function Mailbox({ url, canReply }: { url: string; canReply: boolean }) {
  const [cursor, page] = useState(""),
    [id, select] = useState("");
  const list = useSWR<{ items: Item[]; after?: string; more?: boolean }>(
    url + cursor,
    call,
    { ...options, refreshInterval: 60000 },
  );
  const detail = useSWR(id ? url + "&id=" + id : null, call, {
    shouldRetryOnError: false,
  });
  const { busy, run } = useAction();
  const m = detail.data;
  return (
    <div className="grid gap-4 md:grid-cols-[310px_1fr]">
      <div className={card + " max-h-[65dvh] space-y-2 overflow-auto"}>
        <div className="flex items-center justify-between">
          <strong>Inbox</strong>
          <button className={tab} onClick={() => list.mutate()}>
            Refresh
          </button>
        </div>
        {list.error || !list.data ? (
          <Notice error={list.error} />
        ) : (
          <>
            {!list.data.items.length && (
              <p className="text-sm text-slate-500">
                No matching messages on this page.
              </p>
            )}
            {list.data.items.map((x) => (
              <button
                key={x.id}
                aria-pressed={id === x.id}
                onClick={() => select(x.id)}
                className="w-full rounded-lg border p-3 text-left text-sm aria-pressed:bg-blue-50"
              >
                <strong className="block truncate">
                  {x.subject || "No subject"}
                </strong>
                <span className="block truncate">{x.email}</span>
                <span className="text-xs text-slate-500">
                  {date(x.created_at)}
                </span>
              </button>
            ))}
            {cursor && (
              <button className={tab} onClick={() => page("")}>
                Newest
              </button>
            )}
            {(list.data.more || list.data.after) && (
              <button
                className={tab}
                onClick={() =>
                  page(
                    list.data?.after
                      ? "&after=" + list.data.after
                      : "&offset=" + (Number(cursor.split("=")[1] || 0) + 30),
                  )
                }
              >
                Older
              </button>
            )}
          </>
        )}
      </div>
      <div className={card + " space-y-4 text-sm"}>
        {!id ? (
          <p>Select a message to read it.</p>
        ) : detail.error || !m ? (
          <Notice error={detail.error} />
        ) : (
          <>
            <h2 className="break-words text-lg font-semibold">{m.subject}</h2>
            <p className="break-all text-slate-500">
              Reply to {m.email || "No valid return address"}
            </p>
            <p className="max-h-80 overflow-y-auto whitespace-pre-wrap break-words leading-6">
              {m.message}
            </p>
            {m.reply ? (
              <div className="rounded-lg bg-slate-50 p-3">
                <strong>
                  {m.reply.name} · {m.reply.status}
                </strong>
                <p className="whitespace-pre-wrap break-words">
                  {m.reply.body}
                </p>
              </div>
            ) : (
              canReply &&
              m.email && (
                <form
                  key={id}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const body = new FormData(e.currentTarget).get("body");
                    void run(async () => {
                      try {
                        await call(url + "&id=" + id, { body });
                        toast.success("Reply accepted");
                      } finally {
                        await detail.mutate();
                        await list.mutate();
                      }
                    });
                  }}
                >
                  <textarea
                    name="body"
                    className={field}
                    rows={5}
                    required
                    maxLength={4000}
                    aria-label="Reply"
                    placeholder="Write a reply"
                  />
                  <Button disabled={busy} className="mt-3">
                    Send reply
                  </Button>
                </form>
              )
            )}
          </>
        )}
      </div>
    </div>
  );
}
export function Tools({ diagnostic }: { diagnostic: boolean }) {
  const [code, set] = useState("");
  const base = "/api/desk/work?section=";
  const { data, error } = useSWR(
    diagnostic
      ? base + "diagnostics"
      : code
        ? base + "lookup&code=" + encodeURIComponent(code)
        : null,
    call,
    { shouldRetryOnError: false, revalidateOnFocus: false },
  );
  return (
    <section className={card + " space-y-4 text-sm"}>
      <h2 className="text-lg font-semibold">
        {diagnostic ? "Recent WhatsApp delivery results" : "Find a cooperative"}
      </h2>
      {!diagnostic && (
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            set(String(new FormData(e.currentTarget).get("code")));
          }}
        >
          <input
            name="code"
            className={field + " max-w-sm"}
            placeholder="Exact cooperative ID or subdomain"
            required
          />
          <Button>Search</Button>
        </form>
      )}
      {error ? (
        <Notice error={error} />
      ) : data?.results.length === 0 ? (
        <p>No results.</p>
      ) : (
        data?.results.map((r: Record<string, string>, i: number) => (
          <div key={i} className="rounded-lg bg-slate-50 p-3">
            {diagnostic ? (
              <p>
                {date(r.created_at)} · {r.sender} · {r.delivery}
                {r.meta_error_code ? " · Meta " + r.meta_error_code : ""}
              </p>
            ) : (
              <>
                <strong>
                  {r.name} · {r.cooperative_id}
                </strong>
                <p>
                  {r.status} · {r.subscription_plan} · {r.subscription_status}
                </p>
                <p>{r.portal_subdomain}</p>
              </>
            )}
          </div>
        ))
      )}
    </section>
  );
}
