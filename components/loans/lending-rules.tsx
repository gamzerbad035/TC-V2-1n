"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Archive,
  Check,
  ChevronDown,
  Pencil,
  Plus,
  ShieldCheck,
} from "lucide-react";
import Link from "@/components/shared/navigation-link";
import { LoanQuotePreview } from "@/components/shared/loan-quote-preview";
import { lendingRuleInput, type LendingRule } from "@/lib/lending-rules";
import { memberMoney as money } from "@/lib/member-dashboard";
import { productQuote } from "@/lib/loan-quote";

const endpoint = "/api/cooperative/loan-types";
const primary =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-[#0055e7] px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50";
const secondary =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-[#092963] hover:bg-blue-50 disabled:opacity-50";
const field =
  "mt-1.5 block w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base font-normal text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 sm:text-sm";
const panel = "min-w-0 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6";
const labels = ["Loan terms", "Eligibility", "Review"];
const monthly = (a: number, b: number) =>
  (a === b ? a : a + "–" + b) + (b === 1 ? " month" : " months");
type Terms = Omit<LendingRule, "id" | "status" | "updated_at">;

function Summary({ rule: r }: { rule: Terms }) {
  const conditions = [
    ["Loan amount", money(r.min_amount) + " – " + money(r.max_amount)],
    ["Repayment period", monthly(r.min_duration_months, r.max_duration_months)],
    [
      "Annual interest",
      r.interest_rate +
        "% " +
        (r.interest_type === "reducing" ? "reducing balance" : "flat"),
    ],
    ["One-time fee", (r.processing_fee_percent || 0) + "%"],
    [
      "Membership",
      r.membership_months
        ? monthly(r.membership_months, r.membership_months)
        : "No minimum period",
    ],
    [
      "Guarantors",
      r.num_guarantors_required || (r.requires_guarantor ? 1 : "None"),
    ],
    [
      "Guarantee limit per member",
      r.guarantee_limit ? money(r.guarantee_limit) : "No fixed cap",
    ],
    ["Minimum savings", money(r.savings_floor || 0)],
    ["Savings as a share of the loan", (r.min_savings_percent || 0) + "%"],
    [
      "Total borrowing limit",
      r.savings_multiple
        ? r.savings_multiple + " × savings"
        : "No savings multiple",
    ],
    ["Open loans per member", r.open_limit ?? 1],
    ["Independent review", r.independent_review ? "Required" : "Optional"],
    [
      "Overdue reporting",
      r.grace_days
        ? "After " +
          r.grace_days +
          (r.grace_days === 1 ? " day" : " days") +
          " of grace"
        : "No grace period",
    ],
  ];
  return (
    <dl className="grid min-w-0 gap-x-5 gap-y-4 text-sm sm:grid-cols-2 xl:grid-cols-3">
      {conditions.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs text-slate-500">{label}</dt>
          <dd className="mt-1 font-medium text-slate-900 [overflow-wrap:anywhere]">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function initialValues(rule?: LendingRule) {
  return {
    name: rule?.name ?? "",
    description: rule?.description ?? "",
    min_amount: String(rule?.min_amount ?? ""),
    max_amount: String(rule?.max_amount ?? ""),
    min_duration_months: String(rule?.min_duration_months ?? 1),
    max_duration_months: String(rule?.max_duration_months ?? ""),
    interest_rate: String(rule?.interest_rate ?? ""),
    interest_type: rule?.interest_type === "reducing" ? "reducing" : "flat",
    processing_fee_percent: String(rule?.processing_fee_percent ?? 0),
    membership_months: String(rule?.membership_months ?? 0),
    savings_floor: String(rule?.savings_floor ?? 0),
    min_savings_percent: String(rule?.min_savings_percent ?? 0),
    savings_multiple: String(rule?.savings_multiple ?? 0),
    guarantee_limit: String(rule?.guarantee_limit ?? 0),
    open_limit: String(rule?.open_limit ?? 1),
    grace_days: String(rule?.grace_days ?? 0),
    num_guarantors_required: String(
      rule?.num_guarantors_required || (rule?.requires_guarantor ? 1 : 0),
    ),
    independent_review: rule?.independent_review ?? false,
  };
}

function RuleEditor({
  rule,
  cancel,
  saved,
}: {
  rule?: LendingRule;
  cancel: () => void;
  saved: (r: LendingRule) => void;
}) {
  const [draft, setDraft] = useState(() => initialValues(rule));
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const top = useRef<HTMLDivElement>(null);
  function change(key: keyof typeof draft, value: string | boolean) {
    setDraft((d) => ({ ...d, [key]: value }));
    setError("");
  }
  function go(next: number) {
    setStep(next);
    setError("");
    top.current?.scrollIntoView({ block: "start" });
    top.current?.focus({ preventScroll: true });
  }
  const terms = {
    ...draft,
    name: draft.name.trim(),
    description: draft.description.trim(),
    interest_type:
      draft.interest_type === "reducing"
        ? ("reducing" as const)
        : ("flat" as const),
    requires_guarantor: Number(draft.num_guarantors_required) > 0,
  };
  const parsed = lendingRuleInput.safeParse({ ...terms, status: "active" });
  const preview = parsed.success ? parsed.data : null;
  const numberField = (
    key: keyof typeof draft,
    label: string,
    min = 0,
    max = 100,
    step = 1,
    hint?: string,
  ) => (
    <label className="block min-w-0 text-sm font-medium">
      {label}
      <input
        name={key}
        required
        className={field}
        type="number"
        inputMode={step < 1 ? "decimal" : "numeric"}
        min={min}
        max={max}
        step={step}
        value={String(draft[key])}
        onChange={(e) => change(key, e.target.value)}
      />
      {hint && (
        <span className="mt-1 block text-xs font-normal leading-5 text-slate-500">
          {hint}
        </span>
      )}
    </label>
  );
  async function save() {
    if (lock.current || !preview || step !== 2) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(rule ? endpoint + "/" + rule.id : endpoint, {
        method: rule ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...preview, updated_at: rule?.updated_at }),
      });
      const result = await response.json();
      if (!response.ok || !result.loanType?.id)
        throw Error(
          result.error || "Unable to save. Refresh to check the current terms.",
        );
      saved(result.loanType);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Refresh to check the current terms before retrying.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <div
      className="scroll-mt-24 space-y-4 outline-none"
      ref={top}
      tabIndex={-1}
    >
      <ol className="grid grid-cols-3 gap-2" aria-label="Lending rules setup">
        {labels.map((s, i) => (
          <li
            key={s}
            aria-current={step === i ? "step" : undefined}
            className={
              "flex items-center gap-2 border-b-2 py-3 text-xs font-medium sm:text-sm " +
              (i <= step
                ? "border-blue-600 text-blue-800"
                : "border-slate-200 text-slate-500")
            }
          >
            <span
              className={
                "grid size-6 shrink-0 place-items-center rounded-full " +
                (i <= step ? "bg-blue-100 text-blue-800" : "bg-slate-100")
              }
            >
              {i < step ? <Check size={14} /> : i + 1}
            </span>
            {s}
          </li>
        ))}
      </ol>
      <form
        className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(19rem,1fr)]"
        onSubmit={(e) => {
          e.preventDefault();
          if (step === 2) return;
          if (!terms.name) return setError("Enter a loan type.");
          if (!parsed.success) return setError(parsed.error.issues[0].message);
          try {
            productQuote(
              parsed.data.min_amount,
              parsed.data,
              parsed.data.max_duration_months,
            );
            productQuote(
              parsed.data.max_amount,
              parsed.data,
              parsed.data.max_duration_months,
            );
          } catch {
            return setError(
              "Check the amount limits and longest repayment period. These terms cannot produce a complete schedule.",
            );
          }
          go(step + 1);
        }}
      >
        <div className={panel + " space-y-5"}>
          {step === 0 && (
            <>
              <h2 className="text-lg font-semibold">
                {rule ? "Edit loan terms" : "Set loan terms"}
              </h2>
              <label className="block text-sm font-medium">
                Loan type
                <input
                  className={field}
                  value={draft.name}
                  required
                  maxLength={160}
                  placeholder="e.g. Emergency loan"
                  onChange={(e) => change("name", e.target.value)}
                />
              </label>
              <label className="block text-sm font-medium">
                Purpose or conditions (optional)
                <textarea
                  className={field}
                  value={draft.description}
                  maxLength={5000}
                  rows={2}
                  placeholder="Explain who can apply and what the loan can cover."
                  onChange={(e) => change("description", e.target.value)}
                />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                {numberField(
                  "min_amount",
                  "Minimum amount (₦)",
                  0.01,
                  9999999999999.99,
                  0.01,
                )}
                {numberField(
                  "max_amount",
                  "Maximum amount (₦)",
                  0.01,
                  9999999999999.99,
                  0.01,
                )}
                {numberField(
                  "min_duration_months",
                  "Minimum term (months)",
                  1,
                  600,
                )}
                {numberField(
                  "max_duration_months",
                  "Maximum term (months)",
                  1,
                  600,
                )}
                {numberField(
                  "interest_rate",
                  "Annual interest (%)",
                  0,
                  100,
                  0.01,
                  "Enter 0 for an interest-free loan.",
                )}
                <label className="block text-sm font-medium">
                  Interest calculation
                  <select
                    className={field}
                    value={draft.interest_type}
                    onChange={(e) => change("interest_type", e.target.value)}
                  >
                    <option value="flat">Flat rate</option>
                    <option value="reducing">Reducing balance</option>
                  </select>
                </label>
                {numberField(
                  "processing_fee_percent",
                  "One-time processing fee (%)",
                  0,
                  100,
                  0.01,
                )}
              </div>
            </>
          )}
          {step === 1 && (
            <>
              <h2 className="text-lg font-semibold">
                Eligibility and approval
              </h2>
              <div className="grid gap-5 sm:grid-cols-2">
                {numberField(
                  "membership_months",
                  "Minimum membership (months)",
                  0,
                  600,
                )}
                {numberField(
                  "open_limit",
                  "Open loans per member",
                  1,
                  20,
                  1,
                  "Counts all approved and outstanding loans.",
                )}
                {numberField(
                  "savings_floor",
                  "Minimum savings (₦)",
                  0,
                  9999999999999,
                  0.01,
                  "Includes personal and programme savings.",
                )}
                {numberField(
                  "min_savings_percent",
                  "Savings required (% of loan)",
                  0,
                  100,
                  0.01,
                  "Enter 0 to skip this percentage check.",
                )}
                {numberField(
                  "savings_multiple",
                  "Borrowing limit (× savings)",
                  0,
                  999999,
                  0.01,
                  "Existing debt reduces this limit. Enter 0 to switch it off.",
                )}
                <label className="block text-sm font-medium">
                  Guarantors required
                  <select
                    className={field}
                    value={draft.num_guarantors_required}
                    onChange={(e) =>
                      change("num_guarantors_required", e.target.value)
                    }
                  >
                    <option value="0">None</option>
                    <option value="1">One member</option>
                    <option value="2">Two members</option>
                  </select>
                </label>
                {Number(draft.num_guarantors_required) > 0 &&
                  numberField(
                    "guarantee_limit",
                    "Total guarantee limit per member (₦)",
                    0,
                    9999999999999,
                    0.01,
                    "Includes the full repayment amount plus balances on other guarantees. Enter 0 for no fixed cap.",
                  )}
                {numberField(
                  "grace_days",
                  "Grace period (days)",
                  0,
                  90,
                  1,
                  "Affects overdue reporting only. Payment dates stay the same.",
                )}
                <label className="flex items-start gap-3 text-sm font-medium">
                  <input
                    type="checkbox"
                    className="mt-0.5 size-4 shrink-0 accent-blue-700"
                    checked={draft.independent_review}
                    onChange={(e) =>
                      change("independent_review", e.target.checked)
                    }
                  />
                  <span>
                    Require independent review
                    <span className="mt-1 block text-xs font-normal leading-5 text-slate-500">
                      A different officer must approve the application after
                      assessment.
                    </span>
                  </span>
                </label>
              </div>
            </>
          )}
          {step === 2 && preview && (
            <>
              <h2 className="break-words text-lg font-semibold">
                {preview.name}
              </h2>
              {preview.description && (
                <p className="whitespace-pre-wrap break-words text-sm text-slate-600">
                  {preview.description}
                </p>
              )}
              <Summary rule={preview} />
              <p className="rounded-xl bg-blue-50 p-4 text-sm leading-6 text-blue-950">
                Members will be able to apply under these terms. Existing loan
                agreements stay unchanged. Automatic payments require separate
                member authorisation.
              </p>
            </>
          )}
          {error && (
            <p
              role="alert"
              className="rounded-lg bg-red-50 p-3 text-sm text-red-800"
            >
              {error}
            </p>
          )}
          <div className="flex flex-wrap justify-between gap-3 border-t pt-4">
            <button
              className={secondary}
              disabled={busy}
              type="button"
              onClick={() => (step === 0 ? cancel() : go(step - 1))}
            >
              {step === 0 ? "Cancel" : "Back"}
            </button>
            {step < 2 ? (
              <button key="next" type="submit" className={primary}>
                {step === 0 ? "Continue" : "Review terms"}
                <ArrowRight size={16} />
              </button>
            ) : (
              <button
                key="save"
                type="button"
                className={primary}
                disabled={busy || !preview}
                onClick={save}
              >
                {busy
                  ? "Saving…"
                  : rule?.status === "active"
                    ? "Save changes"
                    : "Open applications"}
              </button>
            )}
          </div>
        </div>
        <aside className="min-w-0 space-y-4 lg:sticky lg:top-24">
          {preview && draft.interest_rate !== "" ? (
            <LoanQuotePreview
              example
              terms={preview}
              principal={preview.min_amount}
              months={preview.max_duration_months}
            />
          ) : (
            <div className={panel}>
              <h3 className="font-semibold">Repayment example</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                Enter the amount range, repayment period and annual rate to see
                the instalments, interest and total cost.
              </p>
            </div>
          )}
          <div className="flex gap-2 px-1 text-xs leading-5 text-slate-600">
            <ShieldCheck size={18} className="shrink-0 text-blue-700" />
            Members review the offer before funding. A repayment schedule starts
            when funds are released.
          </div>
        </aside>
      </form>
    </div>
  );
}

export function LendingRules() {
  const [rules, setRules] = useState<LendingRule[] | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState<LendingRule | "new" | null>(null);
  const [archiving, setArchiving] = useState("");
  const [saving, setSaving] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setError("");
    fetch(endpoint, { cache: "no-store", signal: controller.signal })
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok || !Array.isArray(body.loanTypes)) throw Error();
        if (!controller.signal.aborted) setRules(body.loanTypes);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError("Lending rules could not be loaded.");
      });
    return () => controller.abort();
  }, [retry]);
  const active = rules?.filter((r) => r.status === "active") ?? [];
  const archived = rules?.filter((r) => r.status === "inactive") ?? [];
  function reset() {
    setEditing(null);
    setError("");
    setNotice("");
    setArchiving("");
  }
  function edit(rule: LendingRule | "new") {
    reset();
    setEditing(rule);
  }
  async function archive(rule: LendingRule) {
    if (saving) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(endpoint + "/" + rule.id, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ updated_at: rule.updated_at }),
      });
      if (!res.ok || !(await res.json()).success) throw Error();
      reset();
      setRules(null);
      setRetry((n) => n + 1);
      setNotice(
        "Applications closed for " +
          rule.name +
          ". Existing loans are unchanged.",
      );
    } catch {
      setError(
        "Could not confirm the change. Refresh to check the current rules.",
      );
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="min-w-0 space-y-5 text-slate-900">
      <Link
        className="inline-flex items-center gap-2 text-sm font-medium text-blue-700"
        href="/auth/cooperative/loans"
      >
        <ArrowLeft size={16} />
        Loan management
      </Link>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Loan policies
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {editing
              ? "Review all the terms before making them available to members."
              : "Set how much members can borrow, who can apply and how repayments work."}
          </p>
        </div>
        {!editing && active.length > 0 && (
          <button
            className={primary}
            disabled={saving}
            onClick={() => edit("new")}
          >
            <Plus size={16} />
            Add loan policy
          </button>
        )}
      </header>
      {notice && (
        <p
          role="status"
          className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900"
        >
          {notice}
        </p>
      )}
      {error && (
        <div
          role="alert"
          className="rounded-xl bg-red-50 p-4 text-sm text-red-800"
        >
          {error}{" "}
          {!rules && (
            <button
              className="underline"
              onClick={() => setRetry((n) => n + 1)}
            >
              Retry
            </button>
          )}
        </div>
      )}
      {!rules && !error && (
        <p role="status" className={panel}>
          Loading lending rules…
        </p>
      )}
      {rules &&
        (editing ? (
          <RuleEditor
            rule={editing === "new" ? undefined : editing}
            cancel={reset}
            saved={(r) => {
              reset();
              setRules((current) => [
                r,
                ...(current || []).filter((row) => row.id !== r.id),
              ]);
              setNotice("Applications are open for " + r.name + ".");
            }}
          />
        ) : (
          <>
            {active.length === 0 && (
              <section className={panel}>
                <h2 className="text-lg font-semibold">
                  New applications are closed
                </h2>
                <p className="mb-5 mt-2 max-w-xl text-sm leading-6 text-slate-600">
                  Start with the terms your cooperative has agreed. You can
                  check the repayment schedule before opening applications.
                </p>
                <button className={primary} onClick={() => edit("new")}>
                  Set loan terms
                  <ArrowRight size={16} />
                </button>
              </section>
            )}
            {active.map((r) => (
              <section className={panel + " space-y-5"} key={r.id}>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-emerald-800">
                      Open for applications
                    </p>
                    <h2 className="mt-1 break-words text-lg font-semibold">
                      {r.name}
                    </h2>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      disabled={saving}
                      className={secondary}
                      onClick={() => edit(r)}
                    >
                      <Pencil size={15} />
                      Edit terms
                    </button>
                    <button
                      className={secondary}
                      disabled={saving}
                      onClick={() => setArchiving(r.id)}
                    >
                      <Archive size={15} />
                      Archive
                    </button>
                  </div>
                </div>
                {archiving === r.id && (
                  <div className="space-y-3 rounded-lg bg-amber-50 p-4 text-sm text-amber-950">
                    <p>
                      Close new applications for {r.name}? Existing loans and
                      repayment schedules will stay in place.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        className={secondary}
                        disabled={saving}
                        onClick={() => setArchiving("")}
                      >
                        Cancel
                      </button>
                      <button
                        className={primary}
                        disabled={saving}
                        onClick={() => archive(r)}
                      >
                        {saving ? "Archiving…" : "Confirm archive"}
                      </button>
                    </div>
                  </div>
                )}
                {r.description && (
                  <p className="whitespace-pre-wrap break-words text-sm text-slate-600">
                    {r.description}
                  </p>
                )}
                <Summary rule={r} />
              </section>
            ))}
            {archived.length > 0 && (
              <details className={panel}>
                <summary className="flex cursor-pointer items-center justify-between gap-2 text-sm font-medium">
                  Archived rules ({archived.length})<ChevronDown size={16} />
                </summary>
                <p className="mt-2 text-sm text-slate-500">
                  Members cannot apply under these terms.
                </p>
                {archived.map((r) => (
                  <div
                    key={r.id}
                    className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-4"
                  >
                    <span className="min-w-0 break-words font-medium">
                      {r.name}
                    </span>
                    <button
                      className={secondary}
                      disabled={saving}
                      onClick={() => edit(r)}
                    >
                      Review before reopening
                    </button>
                  </div>
                ))}
              </details>
            )}
          </>
        ))}
    </div>
  );
}
