"use client";
import {PlanAdjustment,type Adjustment} from "@/components/owner/plan-adjustment";
import { useState } from "react";
import { Search, ChevronDown, ArrowUpRight } from "lucide-react";
import Link from "@/components/shared/navigation-link";
import {
  type Invoice,
  invoiceLabel,
  lagosDate,
  planName,
} from "@/lib/platform-billing";
type Account = {
  id: string;
  name: string;
  cooperative_id: string;
  billing: string;
  subscription_plan: string | null;
  subscription_end_date: string | null;
  scheduled_subscription_plan?: string | null;
  scheduled_subscription_start?: string | null;
};
export function SubscriptionManagement({
  accounts,adjustments,
  invoices,
  mode,
  now,
}: {
  accounts: Account[];
  adjustments:Adjustment[];
  invoices: Invoice[];
  mode: string;
  now: number;
}) {
  const [filter, setFilter] = useState("All"),
    [q, search] = useState("");
  const byOrg = new Map<string, Invoice[]>();
  for (const i of invoices) {
    if (!byOrg.has(i.organization_id)) byOrg.set(i.organization_id, []);
    byOrg.get(i.organization_id)!.push(i);
  }
  const due = (o: Account) =>
    ["Active", "Trial"].includes(o.billing) &&
    !!o.subscription_end_date &&
    Date.parse(o.subscription_end_date) > now &&
    Date.parse(o.subscription_end_date) <= now + 7 * 86400000;
  const matches = (o: Account, k: string) =>
    k === "All" || (k === "Ending in 7 days" && due(o)) || k === o.billing;
  const options = Array.from(
    new Set([
      "All",
      "Active",
      "Trial",
      "Ending in 7 days",
      "Awaiting payment",
      "Background check",
      "Expired",
      ...accounts.map((o) => o.billing),
    ]),
  );
  const shown = accounts.filter(
    (o) =>
      matches(o, filter) &&
      [
        o.name,
        o.cooperative_id,
        planName(o.subscription_plan),
        ...(byOrg.get(o.id)?.map((i) => i.reference) || []),
      ].some((v) => v?.toLowerCase().includes(q.trim().toLowerCase())),
  );
  return (
    <section className="space-y-5 pb-24">
      {mode === "test" && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Test mode · Invoice history shows test payments only.
        </p>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {options.slice(0, 4).map((k) => (
          <button
            key={k}
            aria-pressed={filter === k}
            className="rounded-xl border bg-white p-4 text-left aria-pressed:border-indigo-500 aria-pressed:ring-1 aria-pressed:ring-indigo-500"
            onClick={() => setFilter(k)}
          >
            <span className="text-xs font-medium text-slate-600">
              {k === "All" ? "All accounts" : k}
            </span>
            <strong className="mt-2 block text-2xl">
              {accounts.filter((o) => matches(o, k)).length}
            </strong>
          </button>
        ))}
      </div>
      <div className="rounded-2xl border bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b p-4 sm:flex-row">
          <label className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border px-3 focus-within:ring-2 focus-within:ring-indigo-500">
            <Search className="size-4 text-slate-500" />
            <input
              className="h-10 min-w-0 flex-1 text-sm outline-none"
              placeholder="Search name, ID or invoice"
              aria-label="Search subscriptions"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <select
            className="rounded-lg border bg-white p-2 text-sm"
            value={filter}
            aria-label="Subscription status"
            onChange={(e) => setFilter(e.target.value)}
          >
            {options.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </div>
        {!shown.length && (
          <p className="p-10 text-center text-sm text-slate-500">
            No subscriptions match this view.
          </p>
        )}
        <div className="divide-y">
          {shown.map((o) => {
            const rows = byOrg.get(o.id) || [];
            return (
              <details className="group" key={o.id}>
                <summary className="grid cursor-pointer list-none grid-cols-2 items-center gap-3 p-4 sm:p-5 text-sm hover:bg-slate-50 lg:grid-cols-[minmax(0,2fr)_1fr_1fr_1.2fr_auto]">
                  <div className="col-span-2 min-w-0 break-words lg:col-span-1">
                    <strong>{o.name}</strong>
                    <p className="mt-1 font-mono text-xs text-slate-500">
                      {o.cooperative_id}
                    </p>
                  </div>
                  <span>{planName(o.subscription_plan)}</span>
                  <div>
                    <span className="block text-xs text-slate-500">
                      Term ends
                    </span>
                    {lagosDate(o.subscription_end_date)}
                  </div>
                  <span
                    className={
                      "w-fit rounded-lg px-2 py-1 text-xs font-medium " +
                      (o.billing === "Active"
                        ? "bg-emerald-50 text-emerald-800"
                        : o.billing === "Trial"
                          ? "bg-indigo-50 text-indigo-800"
                          : "bg-slate-100 text-slate-700")
                    }
                  >
                    {o.billing}
                  </span>
                  <span className="flex items-center gap-1 text-xs font-medium text-indigo-700">
                    Manage{" "}
                    <ChevronDown className="size-4 group-open:rotate-180" />
                  </span>
                </summary>
                <div className="space-y-3 bg-slate-50 p-5 text-sm">
                  <PlanAdjustment key={o.id+o.subscription_plan} account={o} history={adjustments.filter(row=>row.organization_id===o.id)}/>
                  {o.scheduled_subscription_plan && (
                    <p>
                      Next plan · {planName(o.scheduled_subscription_plan)} from{" "}
                      {lagosDate(o.scheduled_subscription_start)}
                    </p>
                  )}
                  {rows.map((i) => (
                    <div
                      key={i.reference}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-white p-3"
                    >
                      <div className="min-w-0">
                        <p>
                          {lagosDate(i.paid_at || i.created_at)} ·{" "}
                          {planName(i.target_plan)} ·{" "}
                          {i.purpose === "registration"
                            ? "Registration"
                            : planName(i.change_type)}
                        </p>
                        <code className="break-all text-xs text-slate-500">
                          {i.reference}
                        </code>
                      </div>
                      <div className="text-right">
                        <strong>
                          {(i.amount_kobo / 100).toLocaleString("en-NG", {
                            style: "currency",
                            currency: "NGN",
                          })}
                        </strong>
                        <p className="text-xs">{invoiceLabel(i, now)}</p>
                      </div>
                    </div>
                  ))}
                  {!rows.length && <p>No invoices in this billing mode.</p>}
                  <Link
                    className="inline-flex items-center gap-1 font-medium text-indigo-700"
                    href={
                      o.billing === "Background check"
                        ? "/auth/super_admin/approvals"
                        : "/auth/super_admin/organizations/" + o.id
                    }
                  >
                    {o.billing === "Background check"
                      ? "Open background checks"
                      : "View cooperative"}
                    <ArrowUpRight size={15} />
                  </Link>
                </div>
              </details>
            );
          })}
        </div>
      </div>
    </section>
  );
}
