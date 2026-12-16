"use client";
import { useState } from "react";
import useSWR from "swr";
import {
  ArrowRight,
  CheckCircle2,
  History,
  PencilLine,
  CalendarDays,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { PageHeading } from "@/components/console/page-heading";
import Link from "@/components/shared/navigation-link";
import {
  tiers,
  cycles,
  paidPlans,
  validPrices,
  type PaidPlan,
  type PricingRevision,
  type PlanPrices,
} from "@/lib/plan-prices";
import { SUBSCRIPTION_PLANS } from "@/lib/utils/subscription";

const api = "/api/super_admin/packages";
const currency = (v: number) => "₦" + v.toLocaleString("en-NG");
const date = (s: string) =>
  new Date(s).toLocaleString("en-GB", {
    timeZone: "Africa/Lagos",
    dateStyle: "medium",
    timeStyle: "short",
  }) + " WAT";
function Changes({ from, to }: { from: PlanPrices; to: PlanPrices }) {
  return (
    <ul className="divide-y divide-slate-100 text-sm">
      {paidPlans
        .filter((k) => from[k] !== to[k])
        .map((k) => (
          <li
            key={k}
            className="flex flex-wrap items-center justify-between gap-2 py-3"
          >
            <span>{SUBSCRIPTION_PLANS[k].name}</span>
            <span className="flex flex-wrap items-center gap-2 tabular-nums">
              <span className="text-slate-500">{currency(from[k])}</span>
              <ArrowRight size={14} aria-label="to" />
              <strong>{currency(to[k])}</strong>
            </span>
          </li>
        ))}
    </ul>
  );
}
export function PackagePricing() {
  const { data, error, mutate } = useSWR<PricingRevision[]>(
    api,
    async (url) => {
      const r = await fetch(url, { cache: "no-store" });
      if (!r.ok)
        throw Error(
          r.status === 403
            ? "Only platform owners can edit prices."
            : "Prices could not be loaded.",
        );
      return (await r.json()).revisions;
    },
    { shouldRetryOnError: false },
  );
  const [original, start] = useState<PricingRevision | null>(null);
  const [draft, set] = useState<Partial<Record<PaidPlan, string>>>({});
  const [review, confirm] = useState(false),
    [busy, wait] = useState(false),
    [failure, fail] = useState(""),
    [success, done] = useState(false);
  const current = original ?? data?.[0];
  if (!current)
    return error ? (
      <div role="alert">
        {error.message}{" "}
        <Button variant="outline" onClick={() => mutate()}>
          Retry
        </Button>
      </div>
    ) : (
      <div
        role="status"
        className="animate-pulse rounded-2xl border bg-white p-8"
      >
        Loading package prices…
      </div>
    );
  const prices = Object.fromEntries(
    paidPlans.map((k) => [k, Number(draft[k])]),
  ) as PlanPrices;
  const ready =
    validPrices(prices) &&
    paidPlans.some((k) => prices[k] !== current.prices[k]);
  const stale = original && data?.[0]?.revision !== original.revision;
  function reset() {
    start(null);
    confirm(false);
    fail("");
    set({});
  }
  async function publish() {
    if (!original || !ready || busy || stale) return;
    wait(true);
    fail("");
    try {
      const r = await fetch(api, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revision: original.revision, prices }),
      });
      const result = await r.json();
      if (!r.ok || !result.revision) {
        if (r.status === 409) void mutate();
        fail(result.error || "Unable to publish. Please try again.");
        return;
      }
      await mutate([result.revision, ...(data || [])].slice(0, 6), {
        revalidate: false,
      });
      reset();
      done(true);
    } catch {
      fail(
        "Publication could not be confirmed. Check the latest prices before retrying.",
      );
      void mutate();
    } finally {
      wait(false);
    }
  }
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeading
        eyebrow="Billing"
        title="Package pricing"
        description="Set the monthly and annual rates for new registrations and renewals."
      >
        {!original && (
          <Button
            onClick={() => {
              done(false);
              start(current);
              set(
                Object.fromEntries(
                  paidPlans.map((k) => [k, String(current.prices[k])]),
                ),
              );
            }}
          >
            <PencilLine size={16} />
            Edit prices
          </Button>
        )}
      </PageHeading>
      {success && (
        <p
          role="status"
          className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900"
        >
          Prices published. New quotes now use these rates.
        </p>
      )}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-5 sm:px-6">
          <div>
            <h2 className="font-semibold">
              {original ? "Edit package prices" : "Published prices"}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {original
                ? "Enter whole naira amounts."
                : "Base rates in Nigerian naira before discounts."}
            </p>
          </div>
          {!original && (
            <span className="flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">
              <CheckCircle2 size={14} />
              Live
            </span>
          )}
        </header>
        <div className="hidden grid-cols-[1.25fr_1fr_1fr] gap-5 border-b bg-slate-50 px-6 py-3 text-xs font-semibold text-slate-600 md:grid">
          <span>Package</span>
          <span>Monthly · 30 days</span>
          <span>Annual · 365 days</span>
        </div>
        {tiers.map((tier) => {
          const plan = SUBSCRIPTION_PLANS[`${tier}_monthly`];
          const name = plan.name.split(" - ")[0];
          const saving =
            (original ? prices : current.prices)[`${tier}_monthly`] * 12 -
            (original ? prices : current.prices)[`${tier}_annual`];
          return (
            <div
              key={tier}
              className="grid items-start gap-4 border-b border-slate-100 px-5 py-5 min-[440px]:grid-cols-2 sm:px-6 md:grid-cols-[1.25fr_1fr_1fr] md:gap-5"
            >
              <div className="min-[440px]:col-span-2 md:col-span-1">
                <h3 className="font-semibold">{name}</h3>
                <p className="mt-1 text-xs text-slate-500">
                  {plan.maxMembers
                    ? "Up to " + plan.maxMembers + " members"
                    : "Unlimited members"}
                </p>
              </div>
              {cycles.map((cycle) => {
                const code = `${tier}_${cycle}` as const;
                const label = cycle === "monthly" ? "Monthly" : "Annual";
                const value = draft[code] || "";
                return (
                  <div key={code} className="min-w-0">
                    <span className="mb-1 block text-xs font-medium text-slate-500 md:hidden">
                      {label}
                    </span>
                    {original ? (
                      <>
                        <label className="flex items-center gap-2 rounded-lg border bg-white px-3 focus-within:ring-2 focus-within:ring-blue-500">
                          <span className="text-slate-500">₦</span>
                          <input
                            aria-label={name + " " + label.toLowerCase()}
                            inputMode="numeric"
                            value={value}
                            onChange={(e) => {
                              const next = e.target.value;
                              const amount = /^₦?\s*[1-9]\d{0,2}(,\d{3}){1,2}$/.test(next)
                                ? next.replace(/[^0-9]/g, "")
                                : next;
                              set({ ...draft, [code]: amount });
                            }}
                            className="h-11 w-full min-w-0 bg-transparent font-semibold tabular-nums outline-none"
                          />
                        </label>
                        <div className="mt-1.5 text-xs text-slate-500">
                          {!/^[1-9]\d{0,8}$/.test(value) ? (
                            <span className="text-red-700">
                              Enter a whole amount from ₦1 to ₦999,999,999.
                            </span>
                          ) : prices[code] !== current.prices[code] ? (
                            <span className="text-blue-700">
                              {currency(current.prices[code])} →{" "}
                              {currency(prices[code])}
                            </span>
                          ) : (
                            "Unchanged"
                          )}
                        </div>
                      </>
                    ) : (
                      <span className="font-semibold tabular-nums">
                        {currency(current.prices[code])}
                      </span>
                    )}
                    {cycle === "annual" &&
                      (!original || validPrices(prices)) &&
                      saving !== 0 && (
                        <p
                          className={
                            saving > 0
                              ? "mt-1 text-xs text-emerald-700"
                              : "mt-1 text-xs text-amber-800"
                          }
                        >
                          {currency(Math.abs(saving))}{" "}
                          {saving > 0 ? "less" : "more"} than 12 months
                        </p>
                      )}
                  </div>
                );
              })}
            </div>
          );
        })}
        <div className="flex items-start gap-3 bg-slate-50 px-5 py-4 text-sm text-slate-600 sm:px-6">
          <CalendarDays className="mt-0.5 shrink-0" size={17} />
          <p>
            The seven-day trial stays free. Existing invoices, paid terms and
            package features stay unchanged.
          </p>
        </div>
        {original && (
          <footer className="p-5">
            {stale && (
              <p role="alert" className="mb-3 text-sm text-amber-900">
                New prices were published. Cancel this edit to load them.
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" onClick={reset}>
                Cancel
              </Button>
              <Button
                disabled={
                  !ready ||
                  !!stale ||
                  paidPlans.some((k) => !/^[1-9]\d{0,8}$/.test(draft[k] || ""))
                }
                onClick={() => {
                  fail("");
                  confirm(true);
                }}
              >
                Review changes
              </Button>
            </div>
          </footer>
        )}
      </section>
      <p className="mt-4 text-sm text-slate-600">
        For a temporary offer,{" "}
        <Link
          href="/auth/super_admin/marketing"
          className="font-medium text-blue-700 hover:underline"
        >
          manage discounts in Email &amp; promotions
        </Link>
        .
      </p>
      {!!data && data.length > 1 && (
        <section className="mt-8">
          <h2 className="mb-3 flex items-center gap-2 font-semibold">
            <History size={17} />
            Recent price changes
          </h2>
          {data.slice(0, -1).map((entry, i) => (
            <details
              key={entry.revision}
              className="mb-2 rounded-xl border bg-white px-5 py-4"
            >
              <summary className="cursor-pointer text-sm font-medium">
                {date(entry.published_at)}
              </summary>
              <Changes from={data[i + 1].prices} to={entry.prices} />
            </details>
          ))}
        </section>
      )}
      <Dialog
        open={review}
        onOpenChange={(open) => {
          if (!busy) confirm(open);
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto bg-white">
          <DialogTitle>Publish new prices?</DialogTitle>
          <DialogDescription>
            New registrations and renewals will use these rates immediately.
            Existing invoices keep their original totals.
          </DialogDescription>
          <Changes from={current.prices} to={prices} />
          {(failure || stale) && (
            <p role="alert" className="text-sm text-red-700">
              {failure ||
                "Prices changed during editing. Close this review and cancel the edit to reload."}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => confirm(false)}
            >
              Back
            </Button>
            <Button disabled={busy || !!stale} onClick={publish}>
              {busy ? "Publishing…" : "Publish prices"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
