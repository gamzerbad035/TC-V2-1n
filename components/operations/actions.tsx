"use client";
import { useRef, useState, type FormEvent } from "react";
import { useActionPassword } from "@/components/member/use-action-password";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  names,
  entries,
  money,
  type Snapshot,
  type Action,
  type Allocation,
} from "@/lib/operations/model";
import { ArrowRight, CheckCircle2 } from "lucide-react";

export const primary =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-[#0055e7] px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50";
export const plain =
  "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[13px] font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-800 disabled:opacity-50";
export const control =
  "block w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100";
export type Task = {
  kind: Action;
  member?: string;
  parent?: string;
  context?: string;
  value?: string;
};
type Field = [string, string, string?];
const amount: Field = ["amount", "Amount (₦)", "amount"],
  reference: Field = ["reference", "Payment reference"],
  member: Field = ["member", "Member", "member"],
  reason: Field = ["reason", "Reason", "textarea"],
  note: Field = ["reason", "Description", "textarea"];
const setup: Record<Action, [string, Field[]]> = {
  price: [
    "Choose the value of one share. This price is fixed for the register once saved.",
    [["amount", "Price per share (₦)", "amount"]],
  ],
  issue: [
    "Only record capital already paid outside CoovantaOS. This adds shares to the member’s holding.",
    [member, ["units", "Number of fully paid shares", "number"], reference],
  ],
  cycle: [
    "Each active member will owe the same amount for this month. The roster is fixed when you confirm. No money will be collected.",
    [
      ["month", "Contribution month", "month"],
      ["amount", "Amount per member (₦)", "amount"],
    ],
  ],
  receipt: [
    "Record a verified external contribution. A partial payment leaves the remainder due.",
    [amount, reference],
  ],
  consent: [
    "Allow your cooperative to include the full outstanding amount on this month’s payroll schedule. This authorisation expires after payment and does not change future months.",
    [],
  ],
  revoke: [
    "This removes the authorisation from future exports. If payroll has already received a file, contact the cooperative immediately.",
    [],
  ],
  payroll: [
    "Confirm the employer has remitted the exact authorised amount. Use a unique reference for this payment line.",
    [reference],
  ],
  gift: [
    "Record a verified external payment into the shared welfare fund.",
    [member, amount, reference],
  ],
  claim: [
    "Your cooperative will review the request. Give a brief reason and keep sensitive details out of the description.",
    [amount, reason],
  ],
  accept: [
    "This reserves funds for the member. Record payment separately after it is made. The member can read this note.",
    [reason],
  ],
  decline: ["The reason will be visible to the member.", [reason]],
  settle: [
    "Confirm the welfare payment was already made externally. This clears the reservation.",
    [reference],
  ],
  income: [
    "Record external operating income once. Exclude savings, loans and member capital.",
    [amount, note, reference],
  ],
  expense: [
    "Record an external operating expense once. Restricted balances are protected.",
    [amount, note, reference],
  ],
  reverse: [
    "This posts an equal and opposite entry. The original stays in the journal.",
    [reason],
  ],
  meeting: [
    "One resolution per meeting. Active members form the eligible roster. Quorum counts checked-in members. Approval uses the percentage of Yes votes among Yes and No votes, excluding abstentions.",
    [
      ["title", "Meeting title"],
      ["date", "Meeting start (WAT)", "datetime-local"],
      ["venue", "Venue or meeting instructions"],
      ["resolution", "Agenda and resolution for the vote", "textarea"],
      ["quorum", "Minimum members present", "number"],
      ["threshold", "Approval threshold (%)", "number"],
    ],
  ],
  proposal: [
    "Allocate part of the unallocated surplus in proportion to paid shares held now. The allocation is frozen for the meeting. Leave required reserves and other commitments unallocated.",
    [
      ["amount", "Proposed distribution (₦)", "amount"],
      ["reason", "Basis and reserve provision shown to members", "textarea"],
    ],
  ],
  open: [
    "Members on the meeting register can check in and vote. The resolution and any proposed allocation will be locked.",
    [],
  ],
  attend: [
    "Confirm that you are present at this meeting. Your attendance counts towards quorum.",
    [],
  ],
  vote: [
    "You have one vote on this resolution including any attached allocation. Responses cannot be edited. Only aggregate counts are displayed after closing.",
    [["choice", "Your vote", "vote"]],
  ],
  close: [
    "Voting will end immediately. If the resolution passes, any attached dividend becomes payable. Minutes will be visible to eligible members.",
    [["minutes", "Meeting minutes", "textarea"]],
  ],
  cancel: [
    "This cancels the scheduled meeting and frees any proposed allocation. Members will see the reason.",
    [reason],
  ],
  dividend: [
    "Confirm the dividend has already been paid externally to this member. This reduces the recorded amount payable.",
    [reference],
  ],
};
type Preview = {
  summary: string;
  fingerprint: string;
  note?: string;
  roster?: number;
  allocations?: Allocation[];
};
export function ActionDialog({
  task,
  data,
  endpoint,
  close,
  done,
  who,
}: {
  task: Task;
  data: Snapshot;
  endpoint: string;
  close: () => void;
  done: (message: string) => void;
  who: (id: string) => string;
}) {
  const { kind } = task,
    [help, fields] = setup[kind];
  const [values, setValues] = useState<Record<string, string>>({
    ...(task.member ? { member: task.member } : {}),
    ...(task.parent ? { parent: task.parent } : {}),
    ...(task.value ? { amount: task.value } : {}),
  });
  const [preview, setPreview] = useState<Preview | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const key = useRef(""),
    pending = useRef(false);
  const { requestPassword, passwordDialog } = useActionPassword();
  const set = (name: string, value: string) =>
    setValues((prev) => ({ ...prev, [name]: value }));
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      if (!key.current) key.current = crypto.randomUUID();
      const password =
        preview && data.role === "member"
          ? await requestPassword(preview.summary)
          : undefined;
      if (preview && data.role === "member" && !password) return;
      const r = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...values,
          kind,
          version: data.version,
          mode: data.mode,
          key: key.current,
          step: preview ? "confirm" : "preview",
          fingerprint: preview?.fingerprint,
          password,
        }),
      });
      const res = await r.json();
      if (!r.ok) {
        setError(
          res.error || "Could not verify this entry. Refresh and review.",
        );
        return;
      }
      if (!preview) {
        setPreview(res);
        return;
      }
      if (!res.success) throw Error();
      done(entries[kind] + " · Entry " + res.seq);
    } catch {
      setError(
        "Could not confirm the result. Close this window and refresh the register before trying again.",
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  const posting = [
    "issue",
    "receipt",
    "payroll",
    "settle",
    "gift",
    "income",
    "expense",
    "dividend",
    "reverse",
  ].includes(kind);
  return (
    <>
      <Dialog
        open
        onOpenChange={(v) => {
          if (!v && !busy) close();
        }}
      >
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{preview ? "Review entry" : names[kind]}</DialogTitle>
            <DialogDescription>{help}</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="min-w-0 space-y-4">
            {task.context && (
              <p className="whitespace-pre-wrap break-words rounded-xl bg-slate-50 p-3 text-sm">
                {task.context}
              </p>
            )}
            {preview ? (
              <div className="space-y-3">
                <div className="rounded-xl bg-blue-50 px-4 py-3 text-sm text-blue-950">
                  <p className="font-semibold break-words">{preview.summary}</p>
                  {preview.roster != null && (
                    <p className="mt-1">{preview.roster} eligible members</p>
                  )}
                  {preview.note && (
                    <p className="mt-2 whitespace-pre-wrap break-words">
                      {preview.note}
                    </p>
                  )}
                </div>
                {fields.filter(([, , type]) => type === "datetime-local")
                  .length > 0 && (
                  <p className="text-sm">
                    {values.date.replace("T", " ")} WAT · {values.venue}
                    <br />
                    Quorum {values.quorum} · Approval threshold{" "}
                    {values.threshold}%
                  </p>
                )}
                {preview.allocations && (
                  <div className="max-h-48 divide-y overflow-auto text-sm">
                    {preview.allocations.map((a) => (
                      <div
                        key={a.member}
                        className="flex flex-wrap justify-between gap-2 py-2"
                      >
                        <span>{who(a.member)}</span>
                        <b>{money(a.amount)}</b>
                      </div>
                    ))}
                  </div>
                )}
                <p className="text-xs text-slate-600">
                  {data.mode === "test" ? "Test register" : "Live register"} ·{" "}
                  {posting
                    ? "This records the entry only. No transfer will be sent."
                    : "Review the details before confirming."}
                </p>
              </div>
            ) : (
              fields.map(([name, label, type = "text"]) => {
                const props = {
                  id: "op-" + name,
                  required: true,
                  value: values[name] || "",
                  className: control,
                };
                return (
                  <div className="space-y-1.5" key={name}>
                    <label className="text-sm font-medium" htmlFor={props.id}>
                      {label}
                    </label>
                    {type === "member" ? (
                      <select
                        {...props}
                        onChange={(e) => set(name, e.target.value)}
                      >
                        <option value="">Select member</option>
                        {data.people
                          .filter((p) => p.active)
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {who(p.id)}
                            </option>
                          ))}
                      </select>
                    ) : type === "vote" ? (
                      <select
                        {...props}
                        onChange={(e) => set(name, e.target.value)}
                      >
                        <option value="">Choose your vote</option>
                        {["Yes", "No", "Abstain"].map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                    ) : type === "textarea" ? (
                      <textarea
                        {...props}
                        rows={4}
                        maxLength={
                          name === "minutes"
                            ? 4000
                            : name === "resolution"
                              ? 1500
                              : 500
                        }
                        onChange={(e) => set(name, e.target.value)}
                      />
                    ) : (
                      <input
                        {...props}
                        type={type === "amount" ? "text" : type}
                        min={type === "number" ? 1 : undefined}
                        inputMode={type === "amount" ? "decimal" : undefined}
                        maxLength={name === "reference" ? 80 : 180}
                        onChange={(e) => set(name, e.target.value)}
                      />
                    )}
                  </div>
                );
              })
            )}
            {error && (
              <p
                role="alert"
                className="rounded-lg bg-red-50 p-3 text-sm text-red-800"
              >
                {error}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
              <button
                type="button"
                className={plain}
                disabled={busy}
                onClick={() => {
                  if (preview) {
                    setPreview(null);
                    setError("");
                  } else close();
                }}
              >
                {preview ? "Back" : "Cancel"}
              </button>
              <button className={primary} disabled={busy} type="submit">
                {busy ? (
                  "Checking…"
                ) : preview ? (
                  <>
                    <CheckCircle2 size={16} />
                    Confirm
                  </>
                ) : (
                  <>
                    Review
                    <ArrowRight size={16} />
                  </>
                )}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
      {passwordDialog}
    </>
  );
}
