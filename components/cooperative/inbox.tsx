"use client";
import { useState, useEffect } from "react";
import {
  Archive,
  Mail,
  Star,
  Search,
  ArrowLeft,
  Inbox,
  ShieldCheck,
  Receipt,
  Newspaper,
} from "lucide-react";
import Link from "@/components/shared/navigation-link";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
type Item = {
  key: string;
  title: string;
  date: string;
  body: string;
  category: string;
  event?: string;
  starred?: boolean;
  archived?: boolean;
  seen?: boolean;
};
export function CooperativeInbox() {
  const [messages, set] = useState<Item[]>(),
    [selected, pick] = useState(""),
    [filter, change] = useState("All"),
    [search, find] = useState(""),
    [busy, wait] = useState(false),
    [error, fail] = useState(false),
    [subscribed, opt] = useState(false);
  async function load() {
    fail(false);
    try {
      const r = await fetch("/api/cooperative/inbox");
      if (!r.ok) throw Error();
      const d = await r.json();
      set(d.items);
      opt(d.subscribed);
    } catch {
      fail(true);
    }
  }
  useEffect(() => {
    pick(new URLSearchParams(location.search).get("message") || "");
    load();
    const timer = setInterval(() => {
      if (!document.hidden) load();
    }, 60000);
    return () => clearInterval(timer);
  }, []);
  async function update(field: string, value: boolean, keys: string[] = []) {
    if (busy) return;
    wait(true);
    try {
      const r = await fetch("/api/cooperative/inbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ field, value, keys }),
      });
      if (!r.ok) throw Error();
      if (field === "subscribed") opt(value);
      else {
        set((rows) =>
          rows?.map((m) =>
            keys.includes(m.key) ? { ...m, [field]: value } : m,
          ),
        );
        window.dispatchEvent(new Event("inbox-change"));
      }
    } catch {
      toast.error("Could not save this change. Retry shortly.");
    } finally {
      wait(false);
    }
  }
  const rows = messages || [],
    unread = rows.filter((m) => !m.seen && !m.archived),
    current = rows.find((m) => m.key === selected);
  const visible = rows.filter(
    (m) =>
      (filter === "Archive"
        ? m.archived
        : !m.archived &&
          (filter === "All" ||
            filter === m.category ||
            (filter === "Unread" && !m.seen) ||
            (filter === "Starred" && m.starred))) &&
      (m.title + " " + m.body)
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  return (
    <section className="space-y-5 text-slate-900">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Inbox</h1>
          <p className="mt-1 text-sm text-slate-600">
            {messages ? unread.length + " unread" : "Account messages"}
          </p>
        </div>
        <Button asChild variant="outline">
          <Link href="/auth/cooperative/live-support">
            Member conversations
          </Link>
        </Button>
      </header>
      <div className="flex flex-wrap gap-1">
        {[
          "All",
          "Unread",
          "Starred",
          "Security",
          "Activity",
          "Savings",
          "Billing",
          "Updates",
          "Notices",
          "Archive",
        ].map((f) => (
          <button
            key={f}
            onClick={() => {
              change(f);
              pick("");
            }}
            aria-pressed={filter === f}
            className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 aria-pressed:bg-teal-900 aria-pressed:text-white"
          >
            {f}
          </button>
        ))}
      </div>
      <div className="grid min-h-96 overflow-hidden rounded-2xl border bg-white shadow-sm md:grid-cols-[40%_60%]">
        <div className={(current ? "hidden md:block " : "") + "border-r"}>
          <div className="flex items-center gap-2 border-b p-4">
            <Search size={16} />
            <input
              className="w-0 flex-1 text-sm"
              placeholder="Search messages"
              aria-label="Search messages"
              value={search}
              onChange={(e) => {
                find(e.target.value);
                pick("");
              }}
            />
            <button
              disabled={busy || !unread.length}
              onClick={() =>
                update(
                  "seen",
                  true,
                  unread.map((m) => m.key),
                )
              }
              className="text-xs font-semibold text-teal-800 disabled:opacity-50"
            >
              Mark all read
            </button>
          </div>
          <div className="max-h-[60vh] overflow-y-auto">
            {visible.map((m) => (
              <button
                key={m.key}
                disabled={busy}
                onClick={() => {
                  pick(m.key);
                  if (!m.seen) update("seen", true, [m.key]);
                }}
                aria-current={selected === m.key}
                className="block w-full border-b p-4 text-left text-sm hover:bg-slate-50 aria-[current=true]:bg-teal-50"
              >
                <span className="flex items-center gap-2 text-xs text-slate-600">
                  {!m.seen && (
                    <span
                      className="size-2 rounded-full bg-blue-600"
                      aria-label="Unread"
                    />
                  )}
                  {m.category}
                  {m.starred && (
                    <Star className="fill-amber-400 text-amber-500" size={14} />
                  )}
                  <time className="ml-auto">
                    {new Date(m.date).toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "short",
                    })}
                  </time>
                </span>
                <span
                  className={
                    "mt-2 block truncate " +
                    (!m.seen ? "font-bold" : "font-medium")
                  }
                >
                  {m.title}
                </span>
                <span className="mt-1 block truncate text-xs text-slate-500">
                  {m.body}
                </span>
              </button>
            ))}
            {!visible.length && (
              <div className="p-8 text-center text-sm text-slate-600">
                {error ? (
                  <button onClick={load}>Inbox unavailable · Retry</button>
                ) : !messages ? (
                  "Opening inbox…"
                ) : (
                  "No messages in this view"
                )}
              </div>
            )}
          </div>
        </div>
        {current ? (
          <article className="min-w-0 p-5 sm:p-7">
            <div className="flex flex-wrap items-center gap-2">
              <button
                aria-label="Back to messages"
                onClick={() => pick("")}
                className="mr-auto md:hidden"
              >
                <ArrowLeft size={18} />
              </button>
              {(
                [
                  ["starred", Star, "Star", "Unstar"],
                  ["seen", Mail, "Mark read", "Mark unread"],
                  ["archived", Archive, "Archive", "Restore"],
                ] as const
              ).map(([field, Icon, off, on]) => (
                <button
                  className="flex items-center gap-1 rounded-lg border p-2 text-xs hover:bg-slate-50"
                  disabled={busy}
                  key={field}
                  onClick={() => {
                    update(field, !current[field], [current.key]);
                    if (field !== "starred") pick("");
                  }}
                >
                  <Icon size={14} />
                  {current[field] ? on : off}
                </button>
              ))}
            </div>
            <h2 className="mt-6 break-words text-xl font-semibold">
              {current.title}
            </h2>
            <div className="mt-3 flex items-center gap-2 text-xs text-slate-600">
              {current.category === "Security" ? (
                <ShieldCheck size={18} />
              ) : current.category === "Billing" ? (
                <Receipt size={18} />
              ) : (
                <Newspaper size={18} />
              )}
              CoovantaOS ·{" "}
              {new Date(current.date).toLocaleString("en-GB", {
                timeZone: "Africa/Lagos",
              })}{" "}
              WAT
            </div>
            <p className="my-6 whitespace-pre-wrap break-words text-sm leading-7">
              {current.body}
            </p>
            {current.event?.startsWith("activity.") && (
              <Button asChild>
                <Link
                  href={
                    "/auth/cooperative/" +
                    (current.event === "activity.savings.goal_release"
                      ? "withdrawal-requests"
                      : current.event === "activity.savings.release_requested"
                        ? "savings-requests"
                        : current.event.startsWith(
                              "activity.savings.programme_",
                            )
                          ? "savings-programs"
                          : current.event.startsWith(
                                "activity.savings.release_",
                              )
                            ? "savings-requests"
                            : current.category === "Savings"
                              ? "member-savings"
                              : current.event.startsWith("activity.service.")
                                ? "applications"
                                : current.event.startsWith("activity.wallet.")
                                  ? "wallet"
                                  : "members")
                  }
                >
                  View details
                </Link>
              </Button>
            )}
            {current.category === "Billing" && (
              <Button asChild>
                <Link href="/auth/cooperative/subscription">
                  Manage subscription
                </Link>
              </Button>
            )}
          </article>
        ) : (
          <div className="hidden flex-col items-center justify-center gap-3 text-sm text-slate-500 md:flex">
            <Inbox size={32} />
            Select a message to read it here
          </div>
        )}
      </div>
      {messages && (
        <label className="flex items-start gap-3 rounded-xl border bg-white p-4 text-sm">
          <input
            type="checkbox"
            className="mt-1"
            disabled={busy}
            checked={subscribed}
            onChange={(e) => update("subscribed", e.target.checked)}
          />
          <span>
            Send me newsletters and product updates by email.
            <small className="mt-1 block text-slate-600">
              Turning this off also unsubscribes this email address from website newsletters. Security alerts and billing notices continue.
            </small>
          </span>
        </label>
      )}
    </section>
  );
}
