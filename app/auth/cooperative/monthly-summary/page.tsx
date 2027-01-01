import { redirect } from "next/navigation";
import { staffOwner } from "@/lib/staff-owner";
import { CooperativeNav } from "@/components/cooperative/cooperative-nav";
import { loadRecords } from "@/lib/reporting/load";
import { day, money, period, summary } from "@/lib/reporting/records";

export default async function MonthlySummary({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const actor = await staffOwner();
  if (!actor) redirect("/auth/cooperative");
  const org = actor.organization;
  if (
    !/^basic_(monthly|annual)$/.test(org.subscription_plan) ||
    org.subscription_status !== "active" ||
    !(Date.parse(org.subscription_end_date) > Date.now())
  )
    redirect("/auth/cooperative/reports");
  const today = day(Date.now()),
    current = today.slice(0, 7),
    { month: input } = await searchParams;
  const month =
    input && /^20\d\d-(0[1-9]|1[0-2])$/.test(input) && input <= current
      ? input
      : current;
  const [year, num] = month.split("-").map(Number);
  const range = period(
    month + "-01",
    month === current ? today : day(Date.UTC(year, num, 0)),
  );
  const report = await loadRecords(actor.organizationId, { loans: false })
    .then((data) => summary(data, range, today))
    .catch(() => null);
  return (
    <div className="min-h-screen bg-slate-50">
      <CooperativeNav
        organization={org}
        user={{ id: actor.userId, email: actor.email }}
      />
      <main className="mx-auto max-w-5xl space-y-5 p-5 md:p-9">
        <p className="text-sm font-semibold text-teal-700">{org.name}</p>
        <h1 className="text-3xl font-semibold text-[#062363]">
          Monthly financial summary
        </h1>
        <form method="get" className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-sm">
            Statement month
            <input
              name="month"
              type="month"
              min="2000-01"
              max={current}
              key={month}
              defaultValue={month}
              required
              className="rounded-lg border bg-white p-2"
            />
          </label>
          <button className="rounded-lg bg-blue-700 px-4 py-2 text-white">
            View month
          </button>
        </form>
        {report ? (
          <>
            <p className="text-sm">
              {report.mode === "test"
                ? "Simulated activity"
                : "Completed member transactions"}{" "}
              · {range.from} to {range.to} · Lagos time
            </p>
            <section className="grid gap-4 sm:grid-cols-2">
              {[
                ["Deposits", report.stats.deposits],
                ["Loan repayments", report.stats.repayments],
                ["Savings contributions", report.savingsIn],
                ["Savings released", report.savingsOut],
              ].map(([title, value]) => (
                <div key={title} className="rounded-xl border bg-white p-5">
                  <p>{title}</p>
                  <p className="mt-2 break-all text-2xl font-semibold text-[#062363]">
                    {money(Number(value))}
                  </p>
                </div>
              ))}
            </section>
            <p className="text-sm text-slate-600">
              These figures show monthly activity. Savings movements can use
              money already deposited into wallets.
            </p>
          </>
        ) : (
          <p role="alert">Summary unavailable. Select View month to retry.</p>
        )}
      </main>
    </div>
  );
}
