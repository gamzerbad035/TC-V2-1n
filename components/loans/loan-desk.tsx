"use client";
import { Identity } from "@/components/loans/identity";
import { loanNextStep, loanFilter } from "@/lib/loan-steps";
import { useEffect, useState, useRef, useCallback } from "react";
import {
  ChevronDown,
  FileDown,
  Search,
  RefreshCw,
  ArrowUpRight,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import Link from "@/components/shared/navigation-link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useActionPassword } from "@/components/member/use-action-password";
import { LoanRepaymentDialog } from "@/components/member/loan-repayment-dialog";
import { memberMoney as money, loanIsPayable } from "@/lib/member-dashboard";
import { toast } from "sonner";

type Guarantee = {
  id: string;
  borrower: string;
  product: string;
  principal: number;
  total: number;
  months: number;
  status: string;
  response: string;
  balance: number;
};
type Loan = {
  id: string;
  product: string;
  borrower: string;
  number: string;
  status: string;
  purpose: string;
  loan_amount: number;
  total_amount: number;
  amount_paid: number;
  balance: number;
  interest_rate: number;
  monthly_payment: number;
  duration_months: number;
  application_date: string;
  next_payment_due_date: string;
  rejection_reason: string;
  pricing?: { method: string; totalInterest: number; feeAmount: number };
  guarantors: number;
  guarantees: { name: string; response: string }[];
  income: number;
  employment: string;
  eligibility?: {
    joined: string;
    savings: number;
    outstanding: number;
    mode: string;
  };
  grace_days: number;
  independent_review: boolean;
  assessment: string;
  assessed_at: string;
  staff_assessed: boolean;
  accepted_at: string;
  authorised_at: string;
  revision: string;
  verified: boolean;
  automatic: boolean;
  consented_at: string;
  overdue: number;
  due: number;
  review_reason: string;
  proposal?: {
    note: string;
    dates: { number: number; old: string; due: string; amount: number }[];
  };
};
type Statement = {
  revision: string;
  verified: boolean;
  offer: {
    installmentNumber: number;
    principalAmount: number;
    interestAmount: number;
    feeAmount: number;
    totalAmount: number;
  }[];
  schedule: {
    number: number;
    date: string;
    amount: number;
    principal: number;
    interest: number;
    fee: number;
    paid: number;
  }[];
  payments: {
    date: string;
    reference: string;
    amount: number;
    method: string;
  }[];
  events: { at: string; action: string; note: string; actor: string }[];
};
const date = (d: string) =>
  d
    ? new Date(d).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Africa/Lagos",
      })
    : "—";
const title = (s: string) => s?.replaceAll("_", " ");
function stage(l: Loan) {
  if (l.status === "rejected")
    return l.rejection_reason === "Offer declined by member"
      ? "Declined"
      : "Rejected";
  if (!l.verified) return "Needs review";
  if (l.status === "completed") return "Cleared";
  if (l.status === "pending") {
    if (l.guarantees.some((g) => g.response === "declined"))
      return "Guarantee declined";
    if (
      l.guarantees.filter((g) => g.response === "approved").length <
      l.guarantors
    )
      return "Guarantors";
    return l.assessed_at || l.staff_assessed ? "Committee" : "Assessment";
  }
  if (l.status === "approved")
    return !l.accepted_at
      ? "Offer"
      : !l.authorised_at
        ? "Authorisation"
        : "Ready to fund";
  if (l.proposal) return "Rescheduling";
  if (l.status === "defaulted" || l.overdue > 0) return "Overdue";
  if (l.review_reason) return "Needs review";
  return "Active";
}
function download(name: string, rows: unknown[][]) {
  const csv = rows
    .map((row) =>
      row
        .map((x) => {
          const s = String(x ?? "").replaceAll('"', '""');
          return (
            '"' +
            (typeof x === "string" && /^[\s\x00-\x1f]*[=+@-]/.test(s)
              ? "'"
              : "") +
            s +
            '"'
          );
        })
        .join(","),
    )
    .join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }),
  );
  a.download = name + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
async function json(url: string, body?: unknown) {
  const r = await fetch(url, {
    cache: "no-store",
    credentials: "same-origin",
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const data = await r.json();
  if (!r.ok || data.error)
    throw Error(
      data.error ||
        "Unable to confirm this change. Refresh and check the loan.",
    );
  return data;
}
const groups = [
  "All",
  "Applications",
  "Guarantors",
  "Assessment",
  "Committee",
  "Offers & funding",
  "Active",
  "Repayments",
  "Recovery",
  "Restructuring",
  "Cleared",
  "Review",
];
function matches(l: Loan, s: string) {
  switch (s) {
    case "Applications":
      return l.status === "pending";
    case "Guarantors":
      return l.guarantors > 0 && l.status === "pending";
    case "Offers & funding":
      return l.status === "approved";
    case "Active":
      return loanIsPayable(l.status);
    case "Repayments":
      return l.amount_paid > 0 || l.due > 0;
    case "Recovery":
      return l.overdue > 0 || l.status === "defaulted" || !!l.review_reason;
    case "Restructuring":
      return !!l.proposal;
    case "Review":
      return (
        !l.verified ||
        !!l.review_reason ||
        stage(l) === "Guarantee declined" ||
        (loanIsPayable(l.status) && !l.automatic && l.due > 0)
      );
    default:
      return s === "All" || s === stage(l);
  }
}
type Action = {
  loanId: string;
  action: string;
  revision?: string;
  note?: string;
  amount?: number;
  months?: number;
};
type Run = (a: Action, label: string) => Promise<void>;
export function LoanDesk({
  owner = false,
  refresh = 0,
  limited = false,
  intake = "unknown",
}: {
  owner?: boolean;
  refresh?: number;
  limited?: boolean;
  intake?: "open" | "closed" | "unknown";
}) {
  const url = owner
    ? "/api/cooperative/loan-management"
    : "/api/member/loan-management";
  const [data, setData] = useState<{
    loans: Loan[];
    guarantees: Guarantee[];
  } | null>(null);
  const [filter, setFilter] = useState("All"),
    [search, setSearch] = useState(""),
    [error, setError] = useState(""),
    [selected, select] = useState("");
  const [identityReady, setIdentityReady] = useState(false);
  const [saving, setSaving] = useState(false),
    [loading, setLoading] = useState(true);
  const { requestPassword, passwordDialog } = useActionPassword();
  const initialLink = useRef(true);
  const serial = useRef(0),
    busy = useRef(false);
  const load = useCallback(async () => {
    const n = ++serial.current;
    setLoading(true);
    setError("");
    try {
      const d = await json(url);
      if (n === serial.current) {
        setData(d);
        if (initialLink.current) {
          initialLink.current = false;
          const params = new URLSearchParams(window.location.search);
          const id = params.get("loan");
          if (id && d.loans.some((item: Loan) => item.id === id)) {
            select(id);
            setFilter("All");
            requestAnimationFrame(() =>
              document
                .getElementById("record-" + id)
                ?.scrollIntoView({ block: "start" }),
            );
          } else setFilter(loanFilter(params.get("stage")));
        } else select("");
      }
    } catch {
      if (n === serial.current)
        setError("Your loan records could not be refreshed. Please try again.");
    } finally {
      if (n === serial.current) setLoading(false);
    }
  }, [url]);
  useEffect(() => {
    void load();
    return () => {
      serial.current++;
    };
  }, [load, refresh]);
  const run: Run = async (a, label) => {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    try {
      const password = owner ? undefined : await requestPassword(label);
      if (!owner && !password) return;
      if (owner && !window.confirm(label)) return;
      const decision = ["approve", "reject"].includes(a.action);
      await json(
        decision ? "/api/cooperative/loans/review" : url,
        decision
          ? { action: a.action, loanId: a.loanId, notes: a.note }
          : { ...a, password },
      );
      toast.success(
        a.action === "fund"
          ? "Principal credited to the member wallet."
          : "Loan record updated.",
      );
      await load();
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : "Check the loan before trying again.",
      );
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };
  if (error)
    return (
      <div role="alert" className="rounded-xl border bg-white p-5 text-sm">
        {error}{" "}
        <Button variant="outline" onClick={load}>
          Retry
        </Button>
      </div>
    );
  if (!data || loading)
    return (
      <p role="status" className="rounded-xl border bg-white p-6 text-sm">
        Loading loan records…
      </p>
    );
  const all = data.loans
    .slice()
    .sort(
      (a, b) => Date.parse(b.application_date) - Date.parse(a.application_date),
    );
  const active = all.filter((l) => loanIsPayable(l.status));
  const sum = (rows: Loan[], field: "balance" | "overdue" | "amount_paid") =>
    money(
      rows.reduce((n, l) => n + Math.round(Number(l[field] || 0) * 100), 0) /
        100,
    );
  const shown = all.filter(
    (l) =>
      matches(l, filter) &&
      [l.borrower, l.number, l.product, l.id, stage(l)]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase().trim()),
  );
  const tabs = owner
    ? groups
    : [
        "All",
        "Applications",
        "Offers & funding",
        "Active",
        "Repayments",
        "Restructuring",
        "Cleared",
      ];
  return (
    <div className="min-w-0 space-y-5 text-slate-900">
      {passwordDialog}
      {owner && (
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Loan management
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Review applications, authorise funding and track repayments.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-sm font-medium text-blue-800">
            {!limited && (
              <Link
                href="/auth/cooperative/loans?view=rules"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-[#092963] hover:bg-blue-50"
              >
                <SlidersHorizontal className="size-4" />
                Loan policies
              </Link>
            )}
            <Link
              href="/auth/cooperative/reports"
              className="inline-flex items-center gap-1"
            >
              Reports
              <ArrowUpRight className="size-4" />
            </Link>
          </div>
        </header>
      )}
      {owner && !limited && intake !== "open" && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-100 bg-blue-50 p-4 text-sm text-[#092963]">
          <div>
            <h2 className="font-semibold">
              {intake === "closed"
                ? "New loan applications are closed"
                : "Application status unavailable"}
            </h2>
            <p className="mt-1 text-slate-600">
              {intake === "closed"
                ? "Set the loan limits, interest and eligibility rules before accepting applications."
                : "Check your lending rules to see which terms are open to members."}
            </p>
          </div>
          <Link
            href="/auth/cooperative/loans?view=rules"
            className="rounded-xl bg-[#0055e7] px-4 py-2.5 font-medium text-white hover:bg-blue-800"
          >
            {intake === "closed" ? "Set loan policies" : "Check rules"}
          </Link>
        </div>
      )}
      {owner ? <Identity owner /> : <details className="rounded-2xl border bg-white p-4" open={intake==="open" || data.guarantees.length>0}><summary className="cursor-pointer text-sm font-semibold">Member verification · {identityReady?"Verified":"Check status or verify"}</summary><div className="mt-3"><Identity onReady={setIdentityReady} /></div></details>}
      {data.guarantees.length > 0 && (
        <section className="space-y-3 rounded-2xl border border-blue-200 bg-blue-50 p-4">
          <h2 className="flex items-center gap-2 font-semibold">
            <ShieldCheck className="size-5" />
            Guarantee requests & commitments
          </h2>
          <p className="text-sm">
            Outstanding on loans you currently guarantee, including accepted
            commitments on pending applications ·{" "}
            <strong>
              {money(
                data.guarantees
                  .filter(
                    (g) =>
                      g.response === "approved" &&
                      [
                        "pending",
                        "approved",
                        "active",
                        "disbursed",
                        "defaulted",
                      ].includes(g.status),
                  )
                  .reduce((n, g) => n + Number(g.balance), 0),
              )}
            </strong>
          </p>
          {data.guarantees.map((g) => (
            <div className="rounded-xl border bg-white p-4 text-sm" key={g.id}>
              <p className="font-semibold">
                {g.borrower} · {g.product}
              </p>
              <p className="my-2">
                {money(g.principal)} borrowed over {g.months} months. Total
                repayment {money(g.total)}.
              </p>
              {g.response === "pending" && g.status === "pending" ? (
                <>
                  <p className="mb-3 text-slate-600">
                    Accept only if you agree to stand as guarantor for this loan
                    under your cooperative’s rules. This gives no permission to
                    debit your wallet.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      disabled={saving || !identityReady}
                      onClick={() =>
                        run(
                          { action: "guarantee", loanId: g.id },
                          "Stand as guarantor for " +
                            g.borrower +
                            " on a loan totalling " +
                            money(g.total) +
                            "?",
                        )
                      }
                    >
                      Accept guarantee
                    </Button>
                    <Button
                      variant="outline"
                      disabled={saving}
                      onClick={() =>
                        run(
                          { action: "decline_guarantee", loanId: g.id },
                          "Decline this guarantee request?",
                        )
                      }
                    >
                      Decline
                    </Button>
                  </div>
                </>
              ) : (
                <p className="capitalize">
                  {g.response} · Loan {g.status}
                  {loanIsPayable(g.status)
                    ? " · Outstanding " + money(g.balance)
                    : ""}
                </p>
              )}
            </div>
          ))}
        </section>
      )}
      <section className="grid grid-cols-2 divide-x divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:grid-cols-4">
        {[
          [
            owner ? "Awaiting review" : "Applications",
            String(all.filter((l) => l.status === "pending").length),
            "Applications",
          ],
          ["Outstanding", sum(active, "balance"), "Active"],
          ["Repaid", sum(all, "amount_paid"), "Repayments"],
          ["Overdue", sum(active, "overdue"), owner ? "Recovery" : "Active"],
        ].map(([label, value, tab], i) => (
          <button
            key={label}
            className={
              "min-w-0 p-4 text-left transition sm:p-5 " +
              (i === 1
                ? "bg-[#092963] text-white hover:bg-blue-900"
                : "hover:bg-slate-50")
            }
            onClick={() => setFilter(tab)}
          >
            <div className="mb-2 flex items-center justify-between text-xs font-medium opacity-80">
              {label}
              <ArrowUpRight className="size-4" />
            </div>
            <span
              className={
                "block break-words text-base font-semibold tabular-nums sm:text-xl " +
                (i === 3 && active.some((l) => l.overdue > 0)
                  ? "text-red-700"
                  : "")
              }
            >
              {value}
            </span>
          </button>
        ))}
      </section>
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4">
          <h2 className="font-semibold">
            {owner ? "Loan register" : "Loan history"}{" "}
            <span className="ml-1 text-sm font-normal text-slate-500">
              {shown.length}
            </span>
          </h2>
          <div className="flex w-full max-w-full items-center gap-2 sm:w-auto">
            <div className="relative min-w-0 flex-1 sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
              <Input
                aria-label="Search loans"
                className="pl-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  owner ? "Member or reference" : "Loan type or reference"
                }
              />
            </div>
            <Button
              variant="outline"
              size="icon"
              aria-label="Refresh loans"
              disabled={saving}
              onClick={load}
            >
              <RefreshCw className="size-4" />
            </Button>
            {owner && (
              <Button
                variant="outline"
                disabled={!shown.length}
                onClick={() =>
                  download("Loan-register", [
                    [
                      "Reference",
                      "Member number",
                      "Name",
                      "Loan type",
                      "Stage",
                      "Principal",
                      "Total",
                      "Paid",
                      "Outstanding",
                      "Overdue",
                      "Next date",
                      "Automatic",
                    ],
                    ...shown.map((l) => [
                      l.id,
                      l.number,
                      l.borrower,
                      l.product,
                      stage(l),
                      l.loan_amount,
                      l.total_amount,
                      l.amount_paid,
                      loanIsPayable(l.status) ? l.balance : 0,
                      l.overdue,
                      l.next_payment_due_date,
                      l.automatic ? "Yes" : "No",
                    ]),
                  ])
                }
              >
                <FileDown className="size-4" />
                CSV
              </Button>
            )}
          </div>
        </div>
        <nav
          aria-label="Loan filters"
          className="flex flex-wrap gap-2 border-b px-4 pb-4"
        >
          {tabs.map((t) => (
            <button
              aria-pressed={filter === t}
              key={t}
              onClick={() => {
                setFilter(t);
                select("");
              }}
              className={
                "rounded-lg px-3 py-2 text-xs font-medium " +
                (filter === t
                  ? "bg-[#092963] text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-blue-50")
              }
            >
              {t}
              {t === "Review"
                ? " (" + all.filter((l) => matches(l, t)).length + ")"
                : ""}
            </button>
          ))}
        </nav>
        {shown.length === 0 && (
          <div className="mx-auto max-w-lg px-6 py-12 text-center">
            <h3 className="font-semibold">
              {all.length
                ? "No matching loans"
                : owner
                  ? "No applications yet"
                  : "No loan history yet"}
            </h3>
            <p className="mt-2 text-sm text-slate-500">
              {all.length
                ? "Choose another stage or clear your search."
                : owner
                  ? "When members apply, their requests will appear here for review."
                  : intake === "open"
                    ? "Choose Apply for a loan to check eligibility and see repayment estimates."
                    : "Your applications and repayment history will appear here."}
            </p>
          </div>
        )}
        {shown.map((l) => (
          <article
            key={l.id}
            id={"record-" + l.id}
            className="scroll-mt-24 border-b last:border-0"
          >
            <button
              aria-expanded={selected === l.id}
              className="grid w-full grid-cols-[1fr_auto] items-center gap-3 p-4 text-left hover:bg-slate-50 md:grid-cols-[2fr_1fr_1fr_1fr_auto]"
              onClick={() => select(selected === l.id ? "" : l.id)}
            >
              <div className="min-w-0">
                <p className="break-words text-sm font-semibold">
                  {owner ? l.borrower : l.product || "Loan"}
                </p>
                <p className="mt-1 break-words text-xs text-slate-500">
                  {owner
                    ? l.number + " · " + (l.product || "Loan")
                    : date(l.application_date)}{" "}
                  · {l.id.slice(0, 8).toUpperCase()}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">
                  {loanIsPayable(l.status) ? "Balance" : "Principal"}
                </p>
                <p className="text-sm font-semibold">
                  {money(loanIsPayable(l.status) ? l.balance : l.loan_amount)}
                </p>
              </div>
              <div className="hidden md:block">
                <p className="text-xs text-slate-500">
                  {l.next_payment_due_date ? "Next due" : "Applied"}
                </p>
                <p className="text-sm">
                  {date(l.next_payment_due_date || l.application_date)}
                </p>
              </div>
              <span
                className={
                  "w-fit rounded-md px-2.5 py-1 text-xs font-medium " +
                  (matches(l, "Review") || l.overdue > 0
                    ? "bg-amber-50 text-amber-900"
                    : l.status === "completed"
                      ? "bg-emerald-50 text-emerald-800"
                      : "bg-blue-50 text-blue-900")
                }
              >
                {stage(l)}
              </span>
              <ChevronDown
                className={
                  "size-4 justify-self-end " +
                  (selected === l.id ? "rotate-180" : "")
                }
              />
            </button>
            {selected === l.id && (
              <LoanPanel
                loan={l}
                owner={owner}
                url={url}
                run={run}
                saving={saving}
                refresh={load}
              />
            )}
          </article>
        ))}
      </section>
    </div>
  );
}
function LoanPanel({
  loan: l,
  owner,
  url,
  run,
  saving,
  refresh,
}: {
  loan: Loan;
  owner: boolean;
  url: string;
  run: Run;
  saving: boolean;
  refresh: () => void;
}) {
  const [statement, setStatement] = useState<Statement | null>(null),
    [error, setError] = useState(false);
  const [note, write] = useState(""),
    [amount, setAmount] = useState(""),
    [months, setMonths] = useState("1");
  useEffect(() => {
    let stale = false;
    json(url + "?loan=" + encodeURIComponent(l.id))
      .then((d) => {
        if (!stale) setStatement(d);
      })
      .catch(() => {
        if (!stale) setError(true);
      });
    return () => {
      stale = true;
    };
  }, [l.id, url]);
  if (error || (statement && statement.revision !== l.revision))
    return (
      <div className="p-4 text-sm">
        Refresh to get the latest loan record.{" "}
        <Button variant="outline" onClick={refresh}>
          Refresh
        </Button>
      </div>
    );
  if (!statement)
    return (
      <p role="status" className="p-5 text-sm">
        Loading loan details…
      </p>
    );
  const active = loanIsPayable(l.status),
    state = stage(l);
  const action = (
    key: string,
    label: string,
    description: string,
    disabled = false,
    secondary = false,
  ) => (
    <Button
      className="h-auto min-h-10 whitespace-normal"
      disabled={saving || disabled}
      variant={secondary ? "outline" : "default"}
      onClick={() =>
        run(
          {
            loanId: l.id,
            revision: l.revision,
            action: key,
            note,
            months: Number(months),
            amount: Number(amount),
          },
          description,
        )
      }
    >
      {label}
    </Button>
  );
  const notes = (label: string) => (
    <label className="block space-y-2 text-sm font-medium">
      {label}
      <textarea
        value={note}
        onChange={(e) => write(e.target.value)}
        rows={3}
        maxLength={1000}
        placeholder="At least 10 characters"
        className="mt-2 block w-full rounded-lg border bg-white p-3 font-normal"
      />
    </label>
  );
  const rows = statement.schedule.length
    ? statement.schedule
    : (statement.offer || []).map((r) => ({
        number: r.installmentNumber,
        date: "",
        principal: r.principalAmount,
        interest: r.interestAmount,
        fee: r.feeAmount,
        paid: 0,
        amount: r.totalAmount,
      }));
  const exportStatement = () =>
    download("Loan-" + l.id, [
      [
        "Member",
        "Loan type",
        "Reference",
        "Status",
        "Principal",
        "Total",
        "Repaid",
        "Balance",
      ],
      [
        l.borrower,
        l.product,
        l.id,
        state,
        l.loan_amount,
        l.total_amount,
        l.amount_paid,
        active ? l.balance : 0,
      ],
      [],
      ["Instalment", "Due", "Principal", "Interest", "Fee", "Amount", "Paid"],
      ...rows.map((r) => [
        r.number,
        r.date,
        r.principal,
        r.interest,
        r.fee,
        r.amount,
        r.paid,
      ]),
      [],
      ["Date", "Reference", "Method", "Amount"],
      ...statement.payments.map((p) => [
        p.date,
        p.reference,
        p.method,
        p.amount,
      ]),
    ]);
  return (
    <div className="space-y-4 border-t bg-slate-50 p-4 text-sm sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold">
            {l.product} · {l.duration_months} months
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Applied {date(l.application_date)} ·{" "}
            {l.id.slice(0, 8).toUpperCase()}
          </p>
        </div>
        {(active || l.status === "completed") && (
          <Button variant="outline" size="sm" onClick={exportStatement}>
            <FileDown className="size-4" />
            Statement
          </Button>
        )}
      </div>
      <aside className="rounded-xl border border-blue-100 bg-blue-50 p-4 text-blue-950">
        <h4 className="font-semibold">{state}</h4>
        <p className="mt-1 leading-relaxed">{loanNextStep(state, owner)}</p>
      </aside>
      <p className="break-words">{l.purpose}</p>
      <dl className="grid grid-cols-2 gap-3 rounded-xl border bg-white p-4 sm:grid-cols-4">
        {[
          ["Principal", money(l.loan_amount)],
          [
            (l.pricing?.method === "reducing" ? "Reducing" : "Flat") +
              " · " +
              l.interest_rate +
              "% p.a.",
            money(l.pricing?.totalInterest),
          ],
          ["Fees", money(l.pricing?.feeAmount)],
          ["Total due", money(l.total_amount)],
          ...(active || l.status === "completed"
            ? [
                ["Repaid", money(l.amount_paid)],
                ["Balance", money(l.balance)],
                ["Due now", money(l.due)],
                ["Next due", date(l.next_payment_due_date)],
              ]
            : []),
        ].map(([k, v]) => (
          <div key={k}>
            <dt className="text-xs text-slate-500">{k}</dt>
            <dd className="mt-1 break-words font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
      {l.guarantees.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">Guarantors</span>
          {l.guarantees.map((g, i) => (
            <span key={i} className="rounded-lg border bg-white px-3 py-2">
              {g.name} · {g.response}
            </span>
          ))}
        </div>
      )}
      {l.rejection_reason && (
        <p className="rounded-lg bg-amber-50 p-3">{l.rejection_reason}</p>
      )}
      {(!l.verified || (active && !statement.verified)) && (
        <p role="alert" className="rounded-lg bg-amber-50 p-4 text-amber-900">
          The cooperative must check this record before any payment can be
          taken.
        </p>
      )}
      {owner && l.eligibility && (
        <div className="rounded-xl border bg-white p-4">
          <h4 className="mb-2 font-semibold">
            Credit assessment at application
          </h4>
          <p className="leading-6">
            Joined {date(l.eligibility.joined)} · Savings{" "}
            {money(l.eligibility.savings)} · Previous debt{" "}
            {money(l.eligibility.outstanding)} · {title(l.employment)} · Monthly
            income {l.income ? money(l.income) : "undeclared"}
          </p>
          {l.eligibility.mode === "test" && (
            <p className="text-amber-800">
              Test account. Live funding is unavailable.
            </p>
          )}
          {l.independent_review && (
            <p className="mt-2">
              The assessor and approver must be different people.
            </p>
          )}
          {l.assessment && (
            <p className="mt-2 break-words font-medium">{l.assessment}</p>
          )}
        </div>
      )}
      {l.status === "pending" && (
        <div className="space-y-3">
          <p>
            {state === "Guarantors"
              ? "Waiting for guarantors to respond in My loans."
              : state === "Guarantee declined"
                ? "A guarantor declined. The cooperative can return the application for resubmission."
                : state === "Committee"
                  ? "Credit assessment recorded. Awaiting a decision."
                  : "Awaiting a credit assessment."}
          </p>
          {owner && (
            <>
              {notes(
                state === "Assessment"
                  ? "Record affordability, repayment capacity and your recommendation"
                  : "Decision notes",
              )}
              <div className="flex flex-wrap gap-2">
                {state === "Assessment" &&
                  action(
                    "assess",
                    "Record assessment",
                    "Record your recommendation to proceed with this loan?",
                    note.trim().length < 10,
                  )}
                {state === "Committee" &&
                  action(
                    "approve",
                    "Approve offer",
                    "Approve " +
                      money(l.loan_amount) +
                      " for " +
                      l.borrower +
                      "? This sends the offer for acceptance. No money moves.",
                    note.trim().length < 10,
                  )}
                {action(
                  "reject",
                  "Reject application",
                  "Reject this application? The applicant will see your reason.",
                  note.trim().length < 10,
                  true,
                )}
              </div>
            </>
          )}
        </div>
      )}
      {rows.length > 0 && l.status !== "rejected" && (
        <div className="overflow-hidden rounded-xl border bg-white">
          <h4 className="px-4 pt-4 font-semibold">
            {statement.schedule.length
              ? "Repayment schedule"
              : "Proposed monthly payments"}
          </h4>
          <p className="px-4 pb-3 pt-1 text-xs text-slate-500">
            {statement.schedule.length
              ? "Dates follow Lagos time. Grace period for overdue reporting is " +
                l.grace_days +
                " days."
              : "First payment one month after funding. Dates fall on the funding day of each month or the last day of a shorter month."}
          </p>
          <div className="max-h-80 overflow-auto">
            <table className="w-full whitespace-nowrap text-right text-xs tabular-nums">
              <thead className="sticky top-0 bg-slate-100">
                <tr>
                  {[
                    "No.",
                    "Due",
                    "Principal",
                    "Interest",
                    "Fee",
                    "Total",
                    "Paid",
                  ].map((h) => (
                    <th key={h} className="p-3">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.number} className="border-t">
                    {[
                      r.number,
                      r.date ? date(r.date) : "Month " + r.number,
                      money(r.principal),
                      money(r.interest),
                      money(r.fee),
                      money(r.amount),
                      money(r.paid),
                    ].map((v, i) => (
                      <td key={i} className="p-3">
                        {v}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {l.status === "approved" && l.verified && (
        <div className="space-y-3 rounded-xl border border-blue-200 bg-white p-4">
          <h4 className="font-semibold">
            {!l.accepted_at
              ? "Member acceptance required"
              : !l.authorised_at
                ? "Awaiting funding authorisation"
                : "Authorised for wallet funding"}
          </h4>
          <p>
            Principal of {money(l.loan_amount)} goes to the member wallet. Total
            repayment is {money(l.total_amount)}. Automatic payments require
            separate consent after funding.
          </p>
          {owner ? (
            l.accepted_at &&
            (!l.authorised_at ? (
              <>
                {notes("Funding checks and authorisation note")}
                {action(
                  "authorise",
                  "Authorise funding",
                  "Authorise the principal for " +
                    l.borrower +
                    "? A separate action releases funds.",
                  note.trim().length < 10,
                )}
              </>
            ) : (
              <>
                <label className="block">
                  Enter the principal to confirm a real transfer
                  <Input
                    className="mt-2 max-w-xs"
                    type="number"
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                  />
                </label>
                {action(
                  "fund",
                  "Transfer " + money(l.loan_amount),
                  "Transfer " +
                    money(l.loan_amount) +
                    " from the cooperative wallet to " +
                    l.borrower +
                    " (" +
                    l.number +
                    ") now?",
                  Number(amount) !== Number(l.loan_amount),
                )}
              </>
            ))
          ) : (
            <div className="flex flex-wrap gap-2">
              {!l.accepted_at &&
                action(
                  "accept",
                  "Accept offer",
                  "Accept this offer of " +
                    money(l.loan_amount) +
                    " with total repayment of " +
                    money(l.total_amount) +
                    " over " +
                    l.duration_months +
                    " months?",
                )}
              {action(
                "decline",
                "Decline offer",
                "Decline this offer and cancel funding?",
                false,
                true,
              )}
            </div>
          )}
        </div>
      )}
      {active && (
        <div className="space-y-4 rounded-xl border bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="font-semibold">
                Automatic wallet payments · {l.automatic ? "On" : "Off"}
              </h4>
              <p className="mt-1 text-xs text-slate-600">
                {l.automatic
                  ? "Authorised " + date(l.consented_at)
                  : "Manual payments are available for verified loans."}
              </p>
            </div>
            {!owner && l.verified && statement.verified && (
              <LoanRepaymentDialog
                loan={l}
                remainingBalance={Number(l.balance)}
                onSuccess={refresh}
              />
            )}
          </div>
          <p className="text-slate-600">
            Only the unpaid part of each instalment can be collected on its due
            date. A missed payment needs manual attention. No automatic
            catch-up.
          </p>
          {l.review_reason && (
            <p className="rounded-lg bg-amber-50 p-3">{l.review_reason}</p>
          )}
          {!owner &&
            (l.automatic
              ? action(
                  "revoke",
                  "Turn off automatic payments",
                  "Cancel permission for future automatic wallet deductions?",
                  false,
                  true,
                )
              : !l.proposal &&
                l.verified &&
                statement.verified &&
                l.status !== "defaulted" &&
                (l.due > 0 ? (
                  <p>Settle amounts due before authorising future payments.</p>
                ) : (
                  action(
                    "enable",
                    "Authorise automatic payments",
                    "Authorise your wallet for the remaining amounts on the dates listed, up to " +
                      money(l.balance) +
                      " in total? You may cancel before collection.",
                  )
                )))}
          {l.proposal && (
            <div className="space-y-2 rounded-lg bg-blue-50 p-3">
              <h4 className="font-semibold">
                Proposed extension · no additional charges
              </h4>
              <p className="break-words">{l.proposal.note}</p>
              {l.proposal.dates.map((d) => (
                <p key={d.number}>
                  {date(d.old)} → {date(d.due)} · {money(d.amount)}
                </p>
              ))}
              <p>
                The current dates apply until acceptance. Making a payment
                cancels this proposal. Automatic payments remain off.
              </p>
              <div className="flex flex-wrap gap-2">
                {owner ? (
                  action(
                    "cancel_plan",
                    "Withdraw proposal",
                    "Withdraw this extension?",
                    false,
                    true,
                  )
                ) : (
                  <>
                    {action(
                      "accept_plan",
                      "Accept new dates",
                      "Accept these revised dates with no change in the outstanding balance?",
                    )}
                    {action(
                      "decline_plan",
                      "Decline",
                      "Keep the original dates?",
                      false,
                      true,
                    )}
                  </>
                )}
              </div>
            </div>
          )}
          {owner ? (
            <details>
              <summary className="cursor-pointer font-medium text-blue-800">
                Recovery and restructuring
              </summary>
              <div className="mt-3 space-y-3">
                {notes("Follow-up notes or extension reason")}
                {action(
                  "recovery",
                  "Record follow-up",
                  "Save this internal recovery note?",
                  note.trim().length < 10,
                  true,
                )}
                {!l.proposal && l.verified && statement.verified && (
                  <>
                    <label className="block">
                      Shift unpaid dates by months (1–12)
                      <Input
                        className="mt-1 max-w-32"
                        value={months}
                        onChange={(e) => setMonths(e.target.value)}
                        type="number"
                        min={1}
                        max={12}
                      />
                    </label>
                    <p className="text-xs">
                      The borrower sees the reason. Sending the proposal cancels
                      automatic payments. Existing amounts stay unchanged.
                    </p>
                    {action(
                      "propose",
                      "Propose new dates",
                      "Send this extension to the member and stop automatic payments?",
                      note.trim().length < 10 ||
                        Number(months) < 1 ||
                        Number(months) > 12,
                    )}
                  </>
                )}
              </div>
            </details>
          ) : (
            <details>
              <summary className="cursor-pointer font-medium text-blue-800">
                Need help with repayment?
              </summary>
              <div className="mt-3 space-y-3">
                {notes("Message to your cooperative")}
                {action(
                  "request_help",
                  "Request a review",
                  "Send this message? Your current payment obligations will continue.",
                  note.trim().length < 10,
                  true,
                )}
              </div>
            </details>
          )}
        </div>
      )}
      {l.status === "completed" && statement.verified && l.balance === 0 && (
        <p className="rounded-xl bg-emerald-50 p-4 font-medium text-emerald-900">
          Cleared · {money(l.total_amount)} repaid in full. Download the
          statement for your records.
        </p>
      )}
      {statement.payments.length > 0 && (
        <details>
          <summary className="cursor-pointer font-semibold">
            Repayment history ({statement.payments.length})
          </summary>
          {statement.payments.map((r, i) => (
            <p className="mt-2 break-words text-xs" key={i}>
              {date(r.date)} · {money(r.amount)} · {title(r.method)} ·{" "}
              {r.reference}
            </p>
          ))}
        </details>
      )}
      {owner && (
        <details>
          <summary className="cursor-pointer font-semibold">
            Activity and decisions
          </summary>
          {statement.events.map((e, i) => (
            <p key={i} className="mt-2 break-words text-xs">
              {date(e.at)} · {e.actor || "System"} · {title(e.action)}{" "}
              {e.note ? " · " + e.note : ""}
            </p>
          ))}
        </details>
      )}
    </div>
  );
}
