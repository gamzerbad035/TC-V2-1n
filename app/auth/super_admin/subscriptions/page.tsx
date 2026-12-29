import { requirePlatformActor } from "@/lib/console/page-access";
import Link from "@/components/shared/navigation-link";
import { Button } from "@/components/ui/button";
import { PageHeading } from "@/components/console/page-heading";
import { createAdminClient } from "@/lib/supabase/server";
import { OwnerNav } from "@/components/owner/owner-nav";
import { SubscriptionManagement } from "@/components/owner/subscription-management";
import { billingMode, platformInvoices } from "@/lib/platform-invoices";
import {
  effectiveTerm,
  billingLabel,
  registrationReceipts,
} from "@/lib/platform-billing";
export const dynamic = "force-dynamic";
export default async function Page() {
  const { user } = await requirePlatformActor();
  try {
    const [orgs, invoices,changes] = await Promise.all([
      createAdminClient()
        .from("organizations")
        .select(
          "id,name,cooperative_id,status,subscription_status,subscription_plan,subscription_end_date,scheduled_subscription_plan,scheduled_subscription_start,scheduled_subscription_end",
        )
        .order("name"),
      platformInvoices(false),
      createAdminClient().from("cooperative_plan_adjustments").select("id,organization_id,old_plan,new_plan,created_at,notified_at,reason").order("created_at",{ascending:false}),
    ]);
    if (orgs.error) throw Error("Subscription data unavailable. Please retry.");
    const receipt = registrationReceipts(invoices, billingMode),
      now = Date.now();
    const accounts = orgs.data.map((o) => {
      const live = effectiveTerm(o, now);
      return { ...live, billing: billingLabel(live, receipt(live), now) };
    });
    return (
      <div className="min-h-screen">
        <OwnerNav
          user={user}
          pendingCount={
            accounts.filter((o) => o.billing === "Background check").length
          }
        />
        <main className="mx-auto">
          <PageHeading
            eyebrow="Billing"
            title="Subscriptions"
            description="Payments are verified automatically. Track plan terms, renewal dates and invoice history here."
          >
            <Button asChild variant="outline">
              <Link href="/auth/super_admin/packages">Package pricing</Link>
            </Button>
          </PageHeading>
          <SubscriptionManagement
            adjustments={changes.data||[]}
            accounts={accounts}
            invoices={invoices}
            mode={billingMode}
            now={now}
          />
        </main>
      </div>
    );
  } catch {
    return (
      <div className="min-h-screen">
        <OwnerNav user={user} />
        <main className="mx-auto">
          <PageHeading
            eyebrow="Billing"
            title="Subscriptions"
            description="Plans and invoice history"
          />
          <p role="alert" className="rounded-xl border bg-white p-5 text-sm">
            Billing records are temporarily unavailable. Refresh to try again.
          </p>
        </main>
      </div>
    );
  }
}
