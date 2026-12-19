"use client";
import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  MessageSquareText,
  Users,
  Send,
  RefreshCw,
  ShieldCheck,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  memberNotice,
  smsParts,
  smsPhone,
  type SmsTotals,
} from "@/lib/sms-policy";

type Member = {
  id: string;
  full_name: string;
  member_id: string;
  phone: string;
};
type History = {
  id: string;
  title: string;
  message: string;
  created_at: string;
  status: string;
  sender_name: string;
  target_audience: string;
  summary?: SmsTotals;
};
type Props = {
  members: Member[];
  smsHistory: History[];
  organizationId: string;
  organizationName: string;
  usage: number | null;
  limit: number | null;
  disabled: boolean;
};

export function SMSManager({
  members,
  smsHistory,
  organizationId,
  organizationName,
  usage,
  limit,
  disabled,
}: Props) {
  const router = useRouter();
  const [title, setTitle] = useState(""),
    [message, setMessage] = useState(""),
    [filter, setFilter] = useState("");
  const [selected, setSelected] = useState<string[]>([]),
    [busy, setBusy] = useState(false),
    [result, setResult] = useState("");
  const [review, setReview] = useState(false);
  const dispatch = useRef(""),
    guard = useRef(false);
  const rows = members.filter((m) =>
    [m.full_name, m.member_id, m.phone, smsPhone(m.phone)]
      .join(" ")
      .toLowerCase()
      .includes(filter.trim().toLowerCase()),
  );
  const contacts = members.filter((m) => selected.includes(m.id));
  const phones = contacts.map((m) => smsPhone(m.phone)),
    count = new Set(phones).size;
  const preview = message.trim() ? memberNotice(organizationName, message) : "";
  const { units, unicode } = smsParts(preview);
  const total = units * count;
  const remaining = limit === null ? null : Math.max(0, limit - (usage ?? 0));
  const over = remaining !== null && total > remaining;
  const ready =
    !disabled &&
    count > 0 &&
    contacts.length <= 500 &&
    !!preview &&
    !busy &&
    !over;
  const all = !!rows.length && rows.every((m) => selected.includes(m.id));
  const selectRows = () =>
    setSelected(
      all
        ? selected.filter((id) => !rows.some((m) => m.id === id))
        : [...new Set([...selected, ...rows.map((m) => m.id)])].slice(0, 500),
    );
  function edit() {
    setReview(false);
    setResult("");
    dispatch.current = "";
  }
  async function send() {
    if (guard.current || !ready || !review || !dispatch.current) return;
    guard.current = true;
    setBusy(true);
    setResult("");
    try {
      const res = await fetch("/api/cooperative/sms/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId,
          title,
          message,
          preview,
          memberIds: contacts.map((m) => m.id),
          phones,
          requestId: dispatch.current,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setResult(data.error || "Check history before retrying.");
        return;
      }
      setResult(data.message);
      setSelected([]);
      setReview(false);
      setMessage("");
      setTitle("");
      setFilter("");
      dispatch.current = "";
    } catch {
      setResult(
        "We couldn’t confirm the request. Check SMS history before trying again.",
      );
    } finally {
      setBusy(false);
      guard.current = false;
      router.refresh();
    }
  }
  return (
    <section className="min-w-0 space-y-5 text-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-blue-50 p-3 text-blue-700">
            <MessageSquareText />
          </div>
          <div>
            <h1 className="font-semibold text-2xl tracking-tight">
              Member SMS
            </h1>
            <p className="text-sm text-slate-600">
              Service notices from {organizationName}
            </p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={() => router.refresh()}>
          <RefreshCw className="mr-1 size-4" /> Refresh
        </Button>
      </div>
      <div className="rounded-2xl bg-[#092756] p-5 text-white grid gap-5 sm:grid-cols-2 sm:items-center">
        <div>
          <p className="text-xs font-medium text-blue-100">
            {limit === null ? "Premium" : "Standard"} · This month
          </p>
          <p className="mt-1 text-xl font-semibold">
            {usage === null
              ? "Usage unavailable"
              : remaining === null
                ? usage + " units used · Unlimited"
                : remaining + " units left"}
          </p>
          {limit !== null && usage !== null && (
            <>
              <div className="mt-3 h-1.5 rounded-full bg-white/20">
                <div
                  className="h-full rounded-full bg-sky-300"
                  style={{ width: Math.min(100, (100 * usage) / limit) + "%" }}
                />
              </div>
              <p className="mt-2 text-xs text-blue-100">
                {usage} of {limit} units used or reserved
              </p>
            </>
          )}
        </div>
        <p className="text-sm leading-6 text-blue-50 sm:border-l sm:border-white/20 sm:pl-5">
          Notices and verification codes share this allowance. Usage resets on
          the first day of the month at midnight in Lagos.
        </p>
      </div>
      {result && (
        <div role="status" className="rounded-xl border bg-white p-4 text-sm">
          {result}
        </div>
      )}
      <Tabs defaultValue="compose" className="space-y-4">
        <TabsList>
          <TabsTrigger value="compose">New notice</TabsTrigger>
          <TabsTrigger value="history">SMS history</TabsTrigger>
        </TabsList>
        <TabsContent value="compose">
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
            <div className="min-w-0 space-y-4 rounded-2xl border bg-white p-5">
              {review ? (
                <>
                  <h2 className="font-semibold">Review recipients</h2>
                  <p className="text-sm text-slate-600">
                    Only the message in the preview will be sent. This action
                    cannot be undone.
                  </p>
                  <div className="max-h-64 divide-y overflow-auto">
                    {contacts.map((m) => (
                      <p className="py-2 text-sm" key={m.id}>
                        {m.full_name} · +{smsPhone(m.phone)}
                      </p>
                    ))}
                  </div>
                  <Button variant="outline" disabled={busy} onClick={edit}>
                    Edit notice
                  </Button>
                </>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="flex gap-2 items-center font-semibold">
                      <Users className="size-4" />
                      Recipients
                    </h2>
                    <button
                      className="text-sm font-medium text-blue-700"
                      disabled={!rows.length}
                      onClick={selectRows}
                    >
                      {all
                        ? "Deselect"
                        : rows.length > 500
                          ? "Select first 500"
                          : filter
                            ? "Select matches"
                            : "Select all"}
                    </button>
                  </div>
                  <div className="relative">
                    <Search className="absolute top-3 left-3 size-4 text-slate-500" />
                    <Input
                      className="pl-9"
                      placeholder="Find a member by name, ID or phone"
                      aria-label="Search members"
                      value={filter}
                      onChange={(e) => setFilter(e.target.value)}
                    />
                  </div>
                  <div className="max-h-48 overflow-auto divide-y">
                    {rows.map((m) => (
                      <label
                        key={m.id}
                        className="flex gap-3 py-2 items-center cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          className="size-4 accent-blue-700"
                          checked={selected.includes(m.id)}
                          disabled={
                            selected.length >= 500 && !selected.includes(m.id)
                          }
                          onChange={(e) =>
                            setSelected(
                              e.target.checked
                                ? [...selected, m.id]
                                : selected.filter((id) => id !== m.id),
                            )
                          }
                        />
                        <span className="text-sm font-medium">
                          {m.full_name}
                          <span className="block text-xs text-slate-500">
                            {m.member_id} · +{smsPhone(m.phone)}
                          </span>
                        </span>
                      </label>
                    ))}
                    {!rows.length && (
                      <p className="text-sm text-slate-500">
                        {members.length
                          ? "No matches."
                          : "No active members with a valid Nigerian mobile number."}
                      </p>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">
                    {contacts.length} selected · Up to 500 per send. Shared
                    numbers receive one copy.
                  </p>
                  <div className="space-y-2">
                    <Label htmlFor="title">Internal title (optional)</Label>
                    <Input
                      id="title"
                      value={title}
                      maxLength={120}
                      placeholder="For your SMS history"
                      onChange={(e) => setTitle(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="notice">Service notice</Label>
                    <Textarea
                      id="notice"
                      rows={5}
                      maxLength={640}
                      placeholder="Your contribution statement is ready. Sign in to view it."
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                    />
                    <p className="text-xs text-slate-500">
                      {message.length}/640 ·{" "}
                      {unicode ? "Unicode" : "Standard text"}
                    </p>
                  </div>
                </>
              )}
            </div>
            <div className="space-y-4 rounded-2xl border bg-white p-5 min-w-0">
              <h2 className="font-semibold">Message preview</h2>
              <div className="space-y-2 rounded-xl bg-slate-50 p-4">
                <p className="text-xs font-semibold text-blue-700">N-Alert</p>
                <p className="rounded-xl rounded-tl-none border bg-white p-3 text-sm leading-6 whitespace-pre-wrap [overflow-wrap:anywhere]">
                  {preview ||
                    "Your cooperative name and notice will appear here."}
                </p>
              </div>
              <dl className="text-sm space-y-3">
                {[
                  ["Unique numbers", count],
                  ["Units per number", units],
                  ["Total SMS units", total],
                ].map(([k, v]) => (
                  <div
                    key={k}
                    className="flex justify-between gap-1 last:border-t last:pt-3 last:font-semibold"
                  >
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
              <p className="flex gap-2 text-xs text-slate-600 leading-5">
                <ShieldCheck className="size-4 shrink-0 mt-0.5" />
                Use this sender for account and service updates only. Exclude
                promotions, passwords and private financial details.
              </p>
              {over && (
                <p role="alert" className="text-sm text-red-700">
                  This notice exceeds your monthly allowance. Shorten it or
                  choose fewer recipients.
                </p>
              )}
              <Button
                className="w-full gap-2"
                disabled={!ready}
                onClick={
                  review
                    ? send
                    : () => {
                        dispatch.current = crypto.randomUUID();
                        setResult("");
                        setReview(true);
                      }
                }
              >
                <Send className="size-4" />
                {busy
                  ? "Submitting…"
                  : review
                    ? "Send to " + count + " number" + (count === 1 ? "" : "s")
                    : "Review notice"}
              </Button>
            </div>
          </div>
        </TabsContent>
        <TabsContent value="history" className="space-y-3">
          <p className="text-sm text-slate-600">
            The 20 most recent notices. Pending means delivery has not been
            confirmed.
          </p>
          {!smsHistory.length && (
            <p className="rounded-xl border bg-white p-6 text-sm">
              No notices sent yet.
            </p>
          )}
          {smsHistory.map((h) => (
            <article
              key={h.id}
              className="space-y-3 rounded-xl border bg-white p-5 text-sm [overflow-wrap:anywhere]"
            >
              <h3 className="font-semibold">{h.title}</h3>
              <p className="text-xs text-slate-500">
                {new Date(h.created_at).toLocaleString("en-GB", {
                  timeZone: "Africa/Lagos",
                })}{" "}
                WAT · {h.sender_name} · {h.target_audience}
              </p>
              <p className="whitespace-pre-wrap">{h.message}</p>
              {h.summary ? (
                <div className="flex flex-wrap gap-3 text-xs font-medium">
                  <span className="text-emerald-700">
                    {h.summary.delivered} delivered
                  </span>
                  <span className="text-amber-700">
                    {h.summary.pending} pending
                  </span>
                  <span className="text-red-700">
                    {h.summary.failed} failed
                  </span>
                  <span>{h.summary.used} units</span>
                </div>
              ) : (
                <p>{h.status}</p>
              )}
            </article>
          ))}
        </TabsContent>
      </Tabs>
    </section>
  );
}
