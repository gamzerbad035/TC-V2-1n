import { redirect } from "next/navigation";
import { staffOwner } from "@/lib/staff-owner";
import { staffSubscriptionActive } from "@/lib/staff-permissions";
import { UpgradeRequired } from "@/components/cooperative/upgrade-required";
import { CooperativeNav } from "@/components/cooperative/cooperative-nav";
import { CooperativeReports } from "@/components/cooperative/cooperative-reports";
import Link from "@/components/shared/navigation-link";
import { loadRecords } from "@/lib/reporting/load";
import { period, day, summary } from "@/lib/reporting/records";

export const dynamic = "force-dynamic";
export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const actor = await staffOwner();
  if (!actor) redirect("/auth/login");
  const { from, to } = await searchParams;
  const today = day(Date.now());
  async function report() {
    if (!staffSubscriptionActive(actor!.organization))
      return <UpgradeRequired feature="advanced reports" />;
    let range;
    try {
      range = period(from, to);
      if (
        (range.from && range.from < "1900-01-01") ||
        range.from > today ||
        range.to > today
      )
        throw Error();
    } catch {
      return (
        <p role="alert">
          Choose dates in order, up to today.{" "}
          <Link className="text-blue-700" href="/auth/cooperative/reports">
            Reset dates
          </Link>
        </p>
      );
    }
    try {
      const source = await loadRecords(actor!.organizationId, { loans: true });
      return (
        <CooperativeReports
          key={range.from + ":" + range.to}
          name={actor!.organization.name}
          period={range}
          data={summary(source, range, today)}
          today={today}
        />
      );
    } catch {
      return (
        <p role="alert">
          Report unavailable. Refresh to retry. No partial totals are shown.
        </p>
      );
    }
  }
  return (
    <div className="min-h-screen">
      <CooperativeNav organization={actor.organization} />
      <main className="mx-auto">{await report()}</main>
    </div>
  );
}
