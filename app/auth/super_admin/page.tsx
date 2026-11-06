import Link from "next/link";
import { requirePlatformActor } from "@/lib/console/page-access";
import { createAdminClient } from "@/lib/supabase/server";
import { OwnerNav } from "@/components/owner/owner-nav";
import { PlatformOverview } from "@/components/dashboard/overview";
export const dynamic = "force-dynamic";
export default async function OwnerDashboardPage() {
  const { user } = await requirePlatformActor();
  const admin = createAdminClient();
  const billingMode = process.env.PAYSTACK_SECRET_KEY?.startsWith("sk_test_")
    ? "test"
    : "live";
  const [organizations, members, loans, registrationPayments] =
    await Promise.all([
      admin
        .from("organizations")
        .select(
          "id, name, cooperative_id, status, subscription_status, created_at, subscription_end_date",
        )
        .order("created_at", { ascending: false }),
      admin.from("members").select("id", { count: "exact", head: true }),
      admin.from("loans").select("id", { count: "exact", head: true }),
      admin
        .from("cooperative_subscription_invoices")
        .select("organization_id")
        .eq("purpose", "registration")
        .eq("mode", billingMode)
        .eq("status", billingMode === "test" ? "test" : "completed"),
    ]);
  return (
    <div className="min-h-screen bg-muted/30">
      <OwnerNav
        user={user}
        pendingCount={
          organizations.data?.filter((o) => o.status === "pending").length || 0
        }
      />
      <section className="mx-auto max-w-7xl px-4 pt-6">
        <Link
          href="/auth/super_admin/approvals"
          className="block rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-sm text-indigo-900"
        >
          {registrationPayments.error || organizations.error
            ? "Payment review status could not be loaded. Open the approval queue to retry."
            : `${new Set((registrationPayments.data || []).filter((payment) => (organizations.data || []).some((org) => org.id === payment.organization_id && org.status === "pending")).map((payment) => payment.organization_id)).size} paid registrations awaiting background review`}
          . View approval queue →
        </Link>
      </section>
      <PlatformOverview
        organizations={organizations.data || []}
        members={members.count || 0}
        loans={loans.count || 0}
        error={!!(organizations.error || members.error || loans.error)}
      />
    </div>
  );
}
