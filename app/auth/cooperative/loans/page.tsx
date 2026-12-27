import { staffSubscriptionActive } from "@/lib/staff-permissions";
import { staffOwner } from "@/lib/staff-owner";
import { LendingRules } from "@/components/loans/lending-rules";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { CooperativeNav } from "@/components/cooperative/cooperative-nav";
import { LoanDesk } from "@/components/loans/loan-desk";
export const dynamic = "force-dynamic";
export default async function LoanManagement({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  const actor = await staffOwner();
  if (!actor) redirect("/auth/login");
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();
  if (!user) redirect("/auth/login");
  const online = staffSubscriptionActive(actor.organization);
  const settings = (await searchParams).view === "rules";
  const { count, error } = settings
    ? { count: null, error: null }
    : await createAdminClient()
        .from("loan_types")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", actor.organizationId)
        .eq("status", "active");
  return (
    <div className="min-h-screen bg-slate-50">
      <CooperativeNav
        user={user}
        organization={actor.organization}
        pendingCount={0}
      />
      <main className="mx-auto max-w-7xl p-4 md:p-8">
        {!online && (
          <p className="mb-4 rounded-xl border bg-white p-4 text-sm">
            Online applications require Standard or Premium. Loan records and
            existing repayments remain available.
          </p>
        )}
        {settings && online ? (
          <LendingRules />
        ) : (
          <LoanDesk
            limited={!online}
            owner
            intake={
              error || count == null ? "unknown" : count ? "open" : "closed"
            }
          />
        )}
      </main>
    </div>
  );
}
