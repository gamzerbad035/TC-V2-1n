"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogClose,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import Link from "@/components/shared/navigation-link";
import {
  Activity,
  ArrowRight,
  ChevronDown,
  Inbox,
  MailOpen,
  Megaphone,
  PiggyBank,
  Receipt,
  ShieldCheck,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

type Message = {
  key: string;
  date: string;
  title: string;
  body: string;
  category: string;
  seen?: boolean;
  archived?: boolean;
};
export function InboxButton({
  children,
  className,
  label,
  onOpen,
}: {
  children: ReactNode;
  className: string;
  label?: string;
  onOpen?: () => void;
}) {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-label={label}
      className={className}
      onClick={(event) => {
        onOpen?.();
        window.dispatchEvent(
          new CustomEvent("preview-inbox", { detail: event.currentTarget }),
        );
      }}
    >
      {children}
    </button>
  );
}
export function InboxPreview({ onOpen }: { onOpen: () => void }) {
  const trigger = useRef<HTMLButtonElement | null>(null);
  const pending = useRef(new Set<string>());
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [open, setOpen] = useState(false),
    [items, setItems] = useState<Message[]>(),
    [failed, setFailed] = useState(false),
    [retry, setRetry] = useState(0),
    [selected, select] = useState("");
  useEffect(() => {
    function show(event: Event) {
      trigger.current = (event as CustomEvent<HTMLButtonElement>).detail;
      setOnlyUnread(false);
      onOpen();
      select("");
      setItems(undefined);
      setFailed(false);
      setOpen(true);
    }
    window.addEventListener("preview-inbox", show);
    return () => window.removeEventListener("preview-inbox", show);
  }, [onOpen]);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setFailed(false);
    fetch("/api/cooperative/inbox", {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const d = await r.json();
        if (!controller.signal.aborted)
          setItems(d.items.filter((m: Message) => !m.archived));
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [open, retry]);
  async function read(m: Message) {
    select(selected === m.key ? "" : m.key);
    if (selected === m.key || m.seen || pending.current.has(m.key)) return;
    pending.current.add(m.key);
    try {
      const r = await fetch("/api/cooperative/inbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ field: "seen", value: true, keys: [m.key] }),
      });
      if (!r.ok) throw Error();
      setItems((rows) =>
        rows?.map((i) => (i.key === m.key ? { ...i, seen: true } : i)),
      );
      window.dispatchEvent(new Event("inbox-change"));
    } catch {
      toast.error(
        "Could not mark this message as read. Open it again to retry.",
      );
    } finally {
      pending.current.delete(m.key);
    }
  }
  const unread = items?.filter((m) => !m.seen).length;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        showCloseButton={false}
        onCloseAutoFocus={(event) => {
          if (trigger.current?.isConnected) {
            event.preventDefault();
            trigger.current.focus({ preventScroll: true });
          }
        }}
        className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden rounded-3xl border-slate-200 bg-white p-0 text-slate-900 shadow-2xl sm:top-20 sm:right-6 sm:left-auto sm:max-h-[calc(100dvh-6rem)] sm:max-w-md sm:translate-x-0 sm:translate-y-0"
      >
        <header className="shrink-0 border-b border-slate-100 px-4 pt-4 pb-3 sm:px-5">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-blue-50 text-blue-700">
              <Inbox size={21} aria-hidden />
            </span>
            <DialogTitle className="text-lg font-semibold text-[#102449]">
              Inbox
            </DialogTitle>
            <DialogDescription className="sr-only">
              Read recent messages or open the full inbox.
            </DialogDescription>
            <DialogClose
              aria-label="Close inbox"
              className="ml-auto grid size-10 place-items-center rounded-full text-slate-500 hover:bg-slate-100 focus-visible:ring-2"
            >
              <X size={19} />
            </DialogClose>
          </div>
          <div
            role="group"
            aria-label="Filter messages"
            className="mt-3 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1"
          >
            {[false, true].map((filter) => (
              <button
                key={String(filter)}
                type="button"
                aria-pressed={onlyUnread === filter}
                onClick={() => {
                  setOnlyUnread(filter);
                  select("");
                }}
                className="flex min-h-10 items-center justify-center gap-2 rounded-lg text-sm font-medium text-slate-600 hover:text-blue-700 focus-visible:ring-2 aria-pressed:bg-white aria-pressed:text-blue-700 aria-pressed:shadow-sm"
              >
                {filter ? "Unread" : "All messages"}
                {filter && unread !== undefined && (
                  <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-semibold text-blue-800">
                    {unread}
                  </span>
                )}
              </button>
            ))}
          </div>
        </header>
        <div
          key={String(onlyUnread)}
          className="min-h-0 overflow-y-auto overscroll-contain text-sm"
        >
          {failed ? (
            <div
              role="alert"
              className="space-y-3 px-4 py-8 text-center text-slate-600"
            >
              <p>We couldn’t load your messages.</p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setFailed(false);
                  setRetry((v) => v + 1);
                }}
              >
                Try again
              </Button>
            </div>
          ) : !items ? (
            <div role="status" className="space-y-4 p-5">
              <span className="sr-only">Loading messages…</span>
              {[1, 2, 3].map((n) => (
                <div key={n} className="flex gap-3 motion-safe:animate-pulse">
                  <div className="size-9 rounded-full bg-slate-100" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3 w-1/3 rounded bg-slate-200" />
                    <div className="h-3 w-4/5 rounded bg-slate-100" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <PreviewMessages
              items={items}
              onlyUnread={onlyUnread}
              selected={selected}
              onRead={read}
            />
          )}
        </div>
        <footer className="shrink-0 border-t border-slate-100 bg-white p-3 sm:px-5">
          <Link
            href="/auth/cooperative/inbox"
            onClick={() => setOpen(false)}
            className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#0055e7] px-3 text-sm font-semibold text-white transition-colors hover:bg-[#062363] focus-visible:ring-2 focus-visible:ring-offset-2"
          >
            Open full inbox <ArrowRight size={16} aria-hidden />
          </Link>
        </footer>
      </DialogContent>
    </Dialog>
  );
}

const categories = new Map([
  ["Security", ShieldCheck],
  ["Activity", Activity],
  ["Savings", PiggyBank],
  ["Billing", Receipt],
  ["Notices", Megaphone],
  ["Updates", Megaphone],
]);
const lagosTime = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Africa/Lagos",
});

export function PreviewMessages({
  items,
  onlyUnread,
  selected,
  onRead,
}: {
  items: Message[];
  onlyUnread: boolean;
  selected: string;
  onRead: (message: Message) => void;
}) {
  // Keep the expanded message in view when its read receipt arrives.
  const rows = items
    .filter(
      (m) => !m.archived && (!onlyUnread || !m.seen || selected === m.key),
    )
    .slice(0, 6);
  if (!rows.length)
    return (
      <div role="status" className="px-5 py-10 text-center text-slate-600">
        <MailOpen aria-hidden className="mx-auto mb-3 text-blue-600" />
        {onlyUnread ? "You’re all caught up." : "No messages yet."}
      </div>
    );
  return (
    <ul className="divide-y divide-slate-100">
      {rows.map((m) => {
        const expanded = selected === m.key;
        const Icon = categories.get(m.category) ?? Inbox;
        return (
          <li key={m.key} className={expanded ? "bg-blue-50/60" : ""}>
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => onRead(m)}
              className="flex w-full items-start gap-3 px-4 py-4 text-left hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-inset sm:px-5"
            >
              <span
                className={`relative grid size-9 shrink-0 place-items-center rounded-full ${m.seen ? "bg-slate-100 text-slate-500" : "bg-blue-50 text-blue-700"}`}
              >
                <Icon size={17} aria-hidden />
                {!m.seen && (
                  <span className="absolute top-0 right-0 size-2.5 rounded-full bg-blue-600 ring-2 ring-white">
                    <span className="sr-only">Unread</span>
                  </span>
                )}
              </span>
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                <span className="mb-1 flex flex-wrap items-center justify-between gap-x-2 text-xs text-slate-500">
                  <span className={m.seen ? "" : "font-medium text-blue-700"}>
                    {m.category}
                  </span>
                  <time dateTime={m.date}>
                    {lagosTime.format(new Date(m.date))} WAT
                  </time>
                </span>
                <span
                  className={
                    m.seen
                      ? "block font-medium text-slate-800"
                      : "block font-semibold text-[#102449]"
                  }
                >
                  {m.title}
                </span>
                {!expanded && (
                  <span className="mt-1 block truncate text-xs text-slate-500">
                    {m.body}
                  </span>
                )}
              </span>
              <ChevronDown
                size={16}
                aria-hidden
                className={`mt-1 shrink-0 text-slate-500 transition-transform ${expanded ? "rotate-180" : ""}`}
              />
            </button>
            {expanded && (
              <p className="px-4 pb-5 leading-6 whitespace-pre-wrap text-slate-700 [overflow-wrap:anywhere] sm:pr-6 sm:pl-17">
                {m.body}
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}
