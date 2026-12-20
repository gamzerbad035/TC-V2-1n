"use client";
import { useEffect, useState, type ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import Link from "@/components/shared/navigation-link";
import { ArrowRight, MailOpen } from "lucide-react";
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
      onClick={() => {
        onOpen?.();
        window.dispatchEvent(new Event("preview-inbox"));
      }}
    >
      {children}
    </button>
  );
}
export function InboxPreview({ onOpen }: { onOpen: () => void }) {
  const [open, setOpen] = useState(false),
    [items, setItems] = useState<Message[]>(),
    [failed, setFailed] = useState(false),
    [retry, setRetry] = useState(0),
    [selected, select] = useState("");
  useEffect(() => {
    function show() {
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
    if (m.seen) return;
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
    }
  }
  const unread = items?.filter((m) => !m.seen).length;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="flex max-h-[85dvh] flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:top-20 sm:right-6 sm:left-auto sm:max-w-md sm:translate-x-0 sm:translate-y-0 sm:max-h-[calc(100dvh-6rem)]">
        <div className="border-b px-5 py-4">
          <DialogTitle className="text-[#062363]">Inbox</DialogTitle>
          <DialogDescription className="mt-1">
            {items ? unread + " unread · Latest messages" : "Account messages"}
          </DialogDescription>
        </div>
        <div className="min-h-0 divide-y divide-slate-100 overflow-auto overscroll-contain text-sm">
          {failed ? (
            <div role="alert" className="p-5">
              Messages are unavailable.{" "}
              <Button
                variant="outline"
                size="sm"
                onClick={() => setRetry((v) => v + 1)}
              >
                Retry
              </Button>
            </div>
          ) : !items ? (
            <p role="status" className="p-5">
              Loading messages…
            </p>
          ) : !items.length ? (
            <div className="p-8 text-center text-slate-500">
              <MailOpen className="mx-auto mb-3" />
              No messages in your inbox.
            </div>
          ) : (
            items.slice(0, 6).map((m) => (
              <div key={m.key} className={m.seen ? "" : "bg-blue-50/50"}>
                <button
                  type="button"
                  aria-expanded={selected === m.key}
                  onClick={() => read(m)}
                  className="block w-full px-5 py-3 text-left [overflow-wrap:anywhere] hover:bg-slate-50"
                >
                  <span className="mb-1 flex items-center gap-2 text-xs text-slate-500">
                    {!m.seen && (
                      <span
                        aria-label="Unread"
                        className="size-2 rounded-full bg-blue-600"
                      />
                    )}
                    {m.category}
                    <time className="ml-auto">
                      {new Date(m.date).toLocaleString("en-GB", {
                        day: "numeric",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                        timeZone: "Africa/Lagos",
                      })}{" "}
                      WAT
                    </time>
                  </span>
                  <span className="font-medium text-slate-900">{m.title}</span>
                  {selected !== m.key && (
                    <span className="mt-1 line-clamp-1 text-xs text-slate-500">
                      {m.body}
                    </span>
                  )}
                </button>
                {selected === m.key && (
                  <p className="whitespace-pre-line px-5 pb-4 leading-6 text-slate-700 [overflow-wrap:anywhere]">
                    {m.body}
                  </p>
                )}
              </div>
            ))
          )}
        </div>
        <Link
          href="/auth/cooperative/inbox"
          onClick={() => setOpen(false)}
          className="flex items-center justify-center gap-2 border-t p-4 text-sm font-semibold text-blue-700"
        >
          More messages <ArrowRight size={16} />
        </Link>
      </DialogContent>
    </Dialog>
  );
}
