import { billingMode, platformInvoices } from "@/lib/platform-invoices";
import {
  effectiveTerm,
  billingLabel,
  registrationReceipts,
} from "@/lib/platform-billing";
import { requirePlatformActor } from "@/lib/console/page-access";
import { createAdminClient } from "@/lib/supabase/server";
import { OwnerNav } from "@/components/owner/owner-nav";
import { PlatformOverview } from "@/components/ui/fernly-project-dashboard";
export const dynamic = "force-dynamic";
export default async function OwnerDashboardPage() {
  const { user } = await requirePlatformActor();
  const admin = createAdminClient();
  const [organizations, members, loans, registrationPayments] =
    await Promise.all([
      admin
        .from("organizations")
        .select(
          "id, name, cooperative_id, status, subscription_status, subscription_plan, created_at, subscription_end_date,scheduled_subscription_plan,scheduled_subscription_start,scheduled_subscription_end",
        )
        .order("created_at", { ascending: false }),
      admin.from("members").select("id", { count: "exact", head: true }),
      admin.from("loans").select("id", { count: "exact", head: true }),
      platformInvoices(),
    ]);
  const receipt = registrationReceipts(registrationPayments, billingMode);
  const now = Date.now();
  const rows = (organizations.data || []).map((o) => {
    const live = effectiveTerm(o, now);
    return { ...live, billing: billingLabel(live, receipt(live), now) };
  });
  return (
    <div className="min-h-screen bg-muted/30">
      <OwnerNav
        user={user}
        pendingCount={
          rows.filter((o) => o.billing === "Background check").length
        }
      />
      <PlatformOverview
        now={now}
        organizations={rows.map(
          ({ id, name, cooperative_id, created_at, status, billing }) => ({
            id,
            name,
            cooperative_id,
            created_at,
            status,
            billing,
          }),
        )}
        members={members.count || 0}
        loans={loans.count || 0}
        error={!!(organizations.error || members.error || loans.error)}
      />
    </div>
  );
}
