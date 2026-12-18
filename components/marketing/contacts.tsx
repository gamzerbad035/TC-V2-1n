"use client";
import { mailboxes, type ContactChannel } from "@/lib/platform-contact";
import { useState } from "react";
import useSWR from "swr";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Mail } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
const api = "/api/super_admin/marketing/contacts";
type Item = {
  id?: string;
  email: string;
  message?: string;
  channel?: ContactChannel;
  created_at?: string;
  resolved?: boolean;
  confirmed_at?: string;
};
export function Contacts({
  refresh,
  compose,
}: {
  refresh: () => void;
  compose: () => void;
}) {
  const [draft, edit] = useState<{ item: Item; requestId: string } | null>(
    null,
  );
  const [errorText, setError] = useState("");
  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!draft || busy) return;
    const { item, requestId } = draft;
    const fields = new FormData(e.currentTarget);
    wait(true);
    setError("");
    try {
      const r = await fetch(api, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "email",
          requestId,
          title: fields.get("title"),
          body: fields.get("body"),
          recipient: item.message
            ? { kind: "enquiry", id: item.id }
            : { kind: "subscriber", email: item.email },
        }),
      });
      const d = await r.json();
      if (!r.ok || d.ok !== true) {
        setError(d.error || "Email could not be sent. Please try again.");
        if (r.status === 409) void mutate();
        return;
      }
      edit(null);
      toast.success("Email sent to " + item.email + ".");
    } catch {
      setError(
        "Unable to confirm delivery. Please check your connection and try again.",
      );
    } finally {
      wait(false);
    }
  }

  const [view, show] = useState("enquiries"),
    [offset, page] = useState(0),
    [busy, wait] = useState(false);
  const { data, error, mutate } = useSWR<{ items: Item[]; count: number }>(
    api + "?view=" + view + "&offset=" + offset,
    async (url: string) => {
      const r = await fetch(url);
      if (!r.ok) throw Error();
      return r.json();
    },
  );
  async function resolve(item: Item) {
    wait(true);
    try {
      const res = await fetch(api, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id, resolved: !item.resolved }),
      });
      if (!res.ok) throw Error();
      await mutate();
      refresh();
    } catch {
      toast.error("Unable to update this enquiry.");
    } finally {
      wait(false);
    }
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {["enquiries", "subscribers"].map((k) => (
          <Button
            size="sm"
            key={k}
            variant={view === k ? "default" : "outline"}
            onClick={() => {
              show(k);
              page(0);
            }}
          >
            {k === "enquiries" ? "Enquiries" : "Website subscribers"}
          </Button>
        ))}
      </div>
      <p className="text-sm text-slate-600">
        {view === "enquiries"
          ? "Contact form messages and confirmed homepage enquiries appear here. Replying does not subscribe anyone."
          : "Each email includes an unsubscribe link. You can write to one subscriber or create a newsletter for everyone on this list."}
      </p>
      {view === "subscribers" && (
        <Button
          onClick={compose}
          disabled={!data?.count}
          className="w-full sm:w-auto"
        >
          <Mail size={16} />
          Email all subscribers
        </Button>
      )}
      {error ? (
        <Button onClick={() => mutate()}>Retry</Button>
      ) : !data ? (
        <p>Opening contacts…</p>
      ) : (
        <div className="divide-y rounded-2xl border bg-white">
          {!data.count && (
            <p className="p-8 text-center text-sm">No {view} yet.</p>
          )}
          {data.items.map((item) => (
            <article
              key={item.id || item.email}
              className="flex flex-wrap items-center justify-between gap-3 p-5 text-sm"
            >
              <div className="min-w-0 flex-1 basis-64">
                <h3 className="break-all font-semibold">{item.email}</h3>
                <p className="mt-1 text-xs text-slate-500">
                  {item.message
                    ? item.resolved
                      ? "Resolved"
                      : "Open"
                    : "Subscribed"}{" "}
                  ·{" "}
                  {new Date(
                    (item.created_at || item.confirmed_at)!,
                  ).toLocaleDateString("en-GB", {
                    dateStyle: "medium",
                    timeZone: "Africa/Lagos",
                  })}
                </p>
                {item.channel && (
                  <p className="mt-1 break-all text-xs font-medium text-primary">
                    {mailboxes[item.channel].email}
                  </p>
                )}
                {item.message && (
                  <p className="mt-3 whitespace-pre-wrap break-words leading-6">
                    {item.message}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant={item.message ? "outline" : "default"}
                  onClick={() => {
                    setError("");
                    edit({ item, requestId: crypto.randomUUID() });
                  }}
                >
                  <Mail size={15} />
                  {item.message ? "Reply by email" : "Send email"}
                </Button>
                {item.message && (
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() => resolve(item)}
                  >
                    {item.resolved ? "Reopen" : "Mark resolved"}
                  </Button>
                )}
              </div>
            </article>
          ))}
          {data.count > 20 && (
            <div className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
              <Button
                disabled={!offset}
                variant="outline"
                onClick={() => page(offset - 20)}
              >
                Previous
              </Button>
              {offset + 1}–{Math.min(offset + 20, data.count)} of {data.count}
              <Button
                disabled={offset + 20 >= data.count}
                variant="outline"
                onClick={() => page(offset + 20)}
              >
                Next
              </Button>
            </div>
          )}
        </div>
      )}
      <Dialog
        open={!!draft}
        onOpenChange={(open) => {
          if (!open && !busy) edit(null);
        }}
      >
        {draft && (
          <DialogContent className="max-h-[90dvh] overflow-y-auto">
            <DialogTitle>
              {draft.item.message ? "Reply to enquiry" : "Email subscriber"}
            </DialogTitle>
            <DialogDescription className="break-all">
              To · {draft.item.email}
            </DialogDescription>
            {draft.item.channel && (
              <p className="break-all text-sm text-muted-foreground">
                From · {mailboxes[draft.item.channel].email}
              </p>
            )}
            {draft.item.message && (
              <blockquote className="max-h-32 overflow-y-auto whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-3 text-sm">
                {draft.item.message}
              </blockquote>
            )}
            <form className="min-w-0 space-y-4" onSubmit={send}>
              <label className="grid min-w-0 gap-2 text-sm font-medium">
                Subject
                <Input
                  required
                  name="title"
                  maxLength={120}
                  defaultValue={
                    draft.item.message ? "Your CoovantaOS enquiry" : ""
                  }
                  disabled={busy}
                />
              </label>
              <label className="grid min-w-0 gap-2 text-sm font-medium">
                Message
                <Textarea
                  required
                  rows={7}
                  name="body"
                  maxLength={5000}
                  disabled={busy}
                  className="min-w-0 w-full"
                />
              </label>
              <p className="text-sm text-slate-600">
                {draft.item.message
                  ? "Use this reply for the enquiry only."
                  : "This email will include a link to unsubscribe."}
              </p>
              {errorText && (
                <p role="alert" className="text-sm text-red-700">
                  {errorText}
                </p>
              )}
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => edit(null)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={busy}>
                  {busy
                    ? "Sending…"
                    : draft.item.message
                      ? "Send reply"
                      : "Send email"}
                </Button>
              </div>
            </form>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
