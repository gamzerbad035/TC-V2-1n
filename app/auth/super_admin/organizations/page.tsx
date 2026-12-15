import { requirePlatformActor } from "@/lib/console/page-access";
import { PageHeading } from "@/components/console/page-heading";
import { createAdminClient } from "@/lib/supabase/server";
import { OwnerNav } from "@/components/owner/owner-nav";
import { OrganizationsList } from "@/components/owner/organizations-list";
import { billingMode, platformInvoices } from "@/lib/platform-invoices";
import {
  effectiveTerm,
  registrationReceipts,
  readyForCheck,
} from "@/lib/platform-billing";
export const dynamic = "force-dynamic";
export default async function OrganizationsPage() {
  const { user } = await requirePlatformActor();
  const db = createAdminClient();
  const [orgs, usage, payments] = await Promise.all([
    db
      .from("organizations")
      .select(
        "id,name,cooperative_id,status,portal_subdomain,subscription_plan,subscription_end_date,scheduled_subscription_plan,scheduled_subscription_start,scheduled_subscription_end,email,phone",
      )
      .order("created_at", { ascending: false }),
    db.rpc("cooperative_member_usage", { p_org: null }),
    platformInvoices(),
  ]);
  if (orgs.error) throw Error("Unable to load cooperatives. Please retry.");
  const receipt = registrationReceipts(payments, billingMode);
  const now = Date.now();
  const rows = orgs.data.map((o) => ({
    ...effectiveTerm(o, now),
    ready: readyForCheck(o, receipt(o)),
  }));
  return (
    <div className="min-h-screen">
      <OwnerNav user={user} pendingCount={rows.filter((o) => o.ready).length} />
      <main className="mx-auto space-y-5 pb-24">
        <PageHeading
          eyebrow="Workspace"
          title="Cooperatives"
          description="Manage cooperative profiles, portal access and member capacity."
        />
        {usage.error && (
          <p role="alert" className="text-sm text-amber-800">
            Member usage could not be loaded. Refresh to retry.
          </p>
        )}
        <OrganizationsList
          organizations={rows}
          memberUsage={Object.fromEntries(
            (usage.data || []).map((r: any) => [r.organization_id, r]),
          )}
        />
      </main>
    </div>
  );
}
