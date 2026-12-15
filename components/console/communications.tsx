"use client";
import { SectionLoading } from "@/components/shared/page-loading";
import { useEffect, useState, useRef } from "react";
import {
  Mail,
  Megaphone,
  Send,
  Eye,
  RefreshCw,
  AlertTriangle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";
interface Message {
  id: string;
  title: string;
  message: string;
  category: string;
  status: string;
  send_email: boolean;
  recipient_count: number;
  created_at: string;
  expires_at: string | null;
  email_progress: { status: string; recipient_count: number }[];
}
export function Communications({ scope }: { scope: "platform" | "members" }) {
  const endpoint = `/api/${scope === "platform" ? "super_admin" : "cooperative"}/announcements`;
  const [items, setItems] = useState<Message[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [allowed, setAllowed] = useState(false),
    [emailReady, setEmailReady] = useState(false);
  const [title, setTitle] = useState(""),
    [message, setMessage] = useState(""),
    [category, setCategory] = useState("announcement"),
    [expiry, setExpiry] = useState(""),
    [email, setEmail] = useState(false),
    [preview, setPreview] = useState(false),
    [busy, setBusy] = useState(false),
    [sending, setSending] = useState("");
  const requestId = useRef("");
  async function load() {
    try {
      const r = await fetch(endpoint, { cache: "no-store" });
      const data = await r.json();
      if (!r.ok) throw Error(data.error);
      setItems(data.announcements);
      setAllowed(data.canPublish);
      setEmailReady(data.emailReady);
      setError("");
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Unable to load communications",
      );
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void load();
  }, [endpoint]);
  async function publish() {
    setBusy(true);
    try {
      requestId.current ||= crypto.randomUUID();
      const r = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          message,
          category,
          send_email: scope === "platform" && email,
          expires_at: expiry ? new Date(expiry).toISOString() : null,
          request_id: requestId.current,
        }),
      });
      const data = await r.json();
      if (!r.ok) throw Error(data.error);
      setTitle("");
      setMessage("");
      setExpiry("");
      setEmail(false);
      requestId.current = "";
      setPreview(false);
      toast.success(
        "Announcement published" + (email ? " and email queued" : ""),
      );
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Unable to publish");
    } finally {
      setBusy(false);
    }
  }
  async function withdraw(id: string) {
    setSending(id);
    try {
      const r = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const data = await r.json().catch(() => null);
      if (!r.ok)
        throw Error(
          data?.error ||
            (r.status === 401 || r.status === 403
              ? "Your administrator session could not be verified. Refresh and sign in again if needed."
              : "Unable to withdraw announcement. Please retry."),
        );
      setItems((current) =>
        current.map((item) =>
          item.id === id ? { ...item, status: "withdrawn" } : item,
        ),
      );
      await load();
      toast.success(
        "Announcement withdrawn; already submitted emails cannot be recalled.",
      );
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Unable to withdraw announcement",
      );
    } finally {
      setSending("");
    }
  }
  async function sendBatch(id: string) {
    setSending(id);
    try {
      const r = await fetch("/api/super_admin/announcements/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const data = await r.json();
      if (!r.ok) throw Error(data.error);
      toast.success(
        data.processed
          ? `${data.processed} emails accepted by provider`
          : data.message,
      );
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Email submission failed");
      await load();
    } finally {
      setSending("");
    }
  }
  return (
    <div className="space-y-6">
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          {error}
          <Button variant="ghost" onClick={load}>
            Retry
          </Button>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          {
            label: "Published notices",
            value: items.filter((x) => x.status === "published").length,
          },
          {
            label:
              scope === "platform"
                ? "Email recipients queued"
                : "Delivery channel",
            value:
              scope === "platform"
                ? items.reduce((n, x) => n + x.recipient_count, 0)
                : "Member dashboard",
          },
          {
            label:
              scope === "platform" ? "Provider accepted" : "Plan eligibility",
            value:
              scope === "platform"
                ? items
                    .flatMap((x) => x.email_progress)
                    .filter((b) => b.status === "submitted")
                    .reduce((n, b) => n + b.recipient_count, 0)
                : allowed
                  ? "Standard / Premium"
                  : "Upgrade required",
          },
        ].map((s) => (
          <Card key={s.label}>
            <CardContent className="p-5">
              <p className="text-xs text-slate-500">{s.label}</p>
              <p className="mt-2 text-xl font-semibold tracking-tight">
                {s.value}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Megaphone className="h-5 w-5 text-indigo-600" />
              Compose announcement
            </CardTitle>
            <p className="text-sm leading-6 text-slate-500">
              {scope === "platform"
                ? "Publish a service notice for cooperative administrators. Queue an email copy to registered cooperative contacts."
                : "Keep your members informed. Published messages appear on your cooperative’s member dashboards after login."}
            </p>
          </CardHeader>
          <CardContent>
            {!loading && !allowed ? (
              <div className="rounded-lg bg-amber-50 p-4 text-sm leading-6 text-amber-900">
                Member announcements require an active Standard or Premium
                subscription. Check your subscription or contact support if
                platform announcements are disabled.
              </div>
            ) : (
              <form
                className="space-y-5"
                onSubmit={(e) => {
                  e.preventDefault();
                  setPreview(true);
                }}
              >
                <div className="space-y-2">
                  <Label htmlFor="notice-title">Subject</Label>
                  <Input
                    id="notice-title"
                    required
                    maxLength={160}
                    value={title}
                    onChange={(e) => {
                      setTitle(e.target.value);
                      requestId.current = "";
                    }}
                    placeholder="Scheduled maintenance this weekend"
                  />
                  <p className="text-right text-xs text-slate-400">
                    {title.length}/160
                  </p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="notice-category">Notice type</Label>
                  <select
                    id="notice-category"
                    className="h-10 w-full rounded-md border bg-white px-3 text-sm"
                    value={category}
                    onChange={(e) => {
                      setCategory(e.target.value);
                      requestId.current = "";
                    }}
                  >
                    <option value="announcement">Announcement</option>
                    {scope === "platform" && (
                      <option value="maintenance">Maintenance</option>
                    )}
                    <option value="alert">Important alert</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="notice-message">Message</Label>
                  <Textarea
                    id="notice-message"
                    className="min-h-44"
                    required
                    maxLength={10000}
                    rows={7}
                    value={message}
                    onChange={(e) => {
                      setMessage(e.target.value);
                      requestId.current = "";
                    }}
                    placeholder="Explain what is happening, when it starts, and what recipients need to do."
                  />
                  <p className="text-xs text-slate-400">
                    Plain text. Include the maintenance date, time and timezone.
                  </p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="notice-expiry">
                    Remove from dashboards after (optional)
                  </Label>
                  <Input
                    id="notice-expiry"
                    type="datetime-local"
                    value={expiry}
                    onChange={(e) => {
                      setExpiry(e.target.value);
                      requestId.current = "";
                    }}
                  />
                  <p className="text-xs text-slate-400">
                    Uses your device’s timezone. Email copies remain in
                    recipients’ inboxes.
                  </p>
                </div>
                {scope === "platform" && (
                  <label className="flex items-start gap-3 rounded-lg border bg-slate-50 p-4 text-sm">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={email}
                      disabled={!emailReady}
                      onChange={(e) => {
                        setEmail(e.target.checked);
                        requestId.current = "";
                      }}
                    />
                    <span>
                      <span className="font-medium">Queue email copies</span>
                      <span className="mt-1 block text-xs leading-5 text-slate-500">
                        {emailReady
                          ? "One email per unique registered contact. Send queued batches from the history after publishing."
                          : "Email is disabled or the provider is not configured in this environment."}
                      </span>
                    </span>
                  </label>
                )}
                <Button
                  type="submit"
                  disabled={loading || busy || !allowed}
                  className="w-full bg-indigo-600 hover:bg-indigo-700"
                >
                  <Eye className="mr-2 h-4 w-4" />
                  Preview announcement
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-lg">Communication history</CardTitle>
              <p className="mt-1 text-xs text-slate-500">
                Latest 100 announcements
              </p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Refresh announcements"
              onClick={load}
            >
              <RefreshCw className="h-4 w-4" />
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            {loading ? (
              <SectionLoading label="Loading communications" />
            ) : !items.length ? (
              <div className="rounded-xl border border-dashed p-10 text-center">
                <Mail className="mx-auto mb-3 h-7 w-7 text-slate-300" />
                <p className="text-sm font-medium">
                  Your first notice starts here
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Published announcements and email progress will appear here.
                </p>
              </div>
            ) : (
              items.map((item) => {
                const progress = item.email_progress || [];
                const submitted = progress
                  .filter((b) => b.status === "submitted")
                  .reduce((n, b) => n + b.recipient_count, 0);
                const pending = progress.filter(
                  (b) => b.status === "pending" || b.status === "failed",
                ).length;
                const expired =
                  item.expires_at && Date.parse(item.expires_at) <= Date.now();
                return (
                  <article key={item.id} className="rounded-xl border p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge variant="outline">{item.category}</Badge>
                      <span className="text-xs text-slate-500">
                        {new Date(item.created_at).toLocaleString()}
                      </span>
                    </div>
                    <h3 className="mt-3 font-semibold">{item.title}</h3>
                    <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-600">
                      {item.message}
                    </p>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-3">
                      <span className="text-xs font-medium text-slate-500">
                        {item.status === "withdrawn"
                          ? "Withdrawn"
                          : expired
                            ? "Expired"
                            : "Live on dashboards"}
                      </span>
                      {item.status === "published" && (
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={!!sending}
                          onClick={() => withdraw(item.id)}
                        >
                          Withdraw
                        </Button>
                      )}
                    </div>
                    {item.send_email && (
                      <div className="mt-2 rounded-lg bg-slate-50 p-3">
                        <p className="text-xs text-slate-600">
                          {submitted}/{item.recipient_count} accepted by email
                          provider
                        </p>
                        {progress.some((b) => b.status === "review") && (
                          <p className="mt-1 text-xs text-amber-700">
                            An earlier attempt needs provider review before any
                            further sending.
                          </p>
                        )}
                        {progress.some((b) => b.status === "processing") && (
                          <p className="mt-1 text-xs text-slate-500">
                            Batch processing. Refresh, or retry after two
                            minutes if interrupted.
                          </p>
                        )}
                        {item.status === "published" &&
                          !expired &&
                          submitted < item.recipient_count && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="mt-3"
                              disabled={!!sending || !emailReady}
                              onClick={() => sendBatch(item.id)}
                            >
                              <Send className="mr-2 h-3.5 w-3.5" />
                              {sending === item.id
                                ? "Submitting…"
                                : pending
                                  ? "Send next email batch"
                                  : "Check / retry batch"}
                            </Button>
                          )}
                        <p className="mt-2 text-[11px] text-slate-400">
                          Provider acceptance does not confirm inbox delivery.
                        </p>
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>
      <Dialog open={preview} onOpenChange={(v) => !busy && setPreview(v)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Review before publishing</DialogTitle>
            <DialogDescription>
              {scope === "platform"
                ? "Visible to cooperative administrators."
                : "Visible only to members of your cooperative."}
              {email
                ? " Email copies will be queued for registered cooperative contacts."
                : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-xl border bg-slate-50 p-5">
            <Badge variant="outline">{category}</Badge>
            <h2 className="mt-3 text-xl font-semibold">{title}</h2>
            <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-7">
              {message}
            </p>
          </div>
          {email && (
            <p className="flex items-start gap-2 text-xs leading-5 text-amber-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              Review dates and contact details. Submitted emails cannot be
              recalled.
            </p>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => setPreview(false)}
            >
              Keep editing
            </Button>
            <Button onClick={publish} disabled={busy}>
              {busy ? "Publishing…" : "Publish announcement"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
