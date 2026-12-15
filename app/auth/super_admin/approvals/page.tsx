import { requirePlatformActor } from "@/lib/console/page-access";
import { createAdminClient } from "@/lib/supabase/server";
import { OwnerNav } from "@/components/owner/owner-nav";
import { PageHeading } from "@/components/console/page-heading";
import { ApprovalsTable } from "@/components/owner/approvals-table";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
export const dynamic = "force-dynamic";
export default async function Page() {
  const actor = await requirePlatformActor();
  const { user } = actor;
  const db = createAdminClient();
  const billingMode = process.env.PAYSTACK_SECRET_KEY?.startsWith("sk_test_")
    ? "test"
    : "live";
  const [pending, processed, payments] = await Promise.all([
    db
      .from("organizations")
      .select("*")
      .eq("status", "pending")
      .order("created_at", { ascending: false }),
    db
      .from("organizations")
      .select("*")
      .in("status", ["approved", "active", "rejected"])
      .order("updated_at", { ascending: false })
      .limit(10),
    db
      .from("cooperative_subscription_invoices")
      .select(
        "organization_id,reference,status,mode,paid_at,amount_kobo,provider_id,target_plan",
      )
      .eq("purpose", "registration")
      .order("created_at", { ascending: false }),
  ]);
  const confirmed = new Set(
    (payments.data || [])
      .filter(
        (p) =>
          p.mode === billingMode &&
          p.status === (billingMode === "test" ? "test" : "completed") &&
          p.paid_at &&
          p.provider_id,
      )
      .map((p) => p.organization_id + ":" + p.target_plan),
  );
  const isSubmitted = (org: { id: string; subscription_plan: string | null }) =>
    org.subscription_plan === "trial" ||
    confirmed.has(org.id + ":" + org.subscription_plan);
  const ready = (pending.data || []).filter(isSubmitted);
  const waiting = (pending.data || []).filter((org) => !isSubmitted(org));
  return (
    <div className="min-h-screen">
      <OwnerNav user={user} pendingCount={ready.length} />
      <main className="mx-auto">
        <PageHeading
          eyebrow="Cooperative onboarding"
          title="Approval queue"
          description="Review registration details and make clear, accountable onboarding decisions."
        />
        {pending.error || processed.error || payments.error ? (
          <p
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800"
          >
            Registration data could not be loaded. Refresh before making a
            decision.
          </p>
        ) : (
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">
                  Awaiting review · {ready.length}
                </CardTitle>
                <CardDescription>
                  Cooperatives must be approved before administrators can access
                  their workspace. Paid plans also require a verified payment in
                  the configured billing mode.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ApprovalsTable
                  organizations={ready}
                  status="pending"
                  payments={payments.data || []}
                  billingMode={billingMode}
                />
              </CardContent>
            </Card>
            {waiting.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">
                    Awaiting payment confirmation · {waiting.length}
                  </CardTitle>
                  <CardDescription>
                    Saved registrations enter the review queue once the payment
                    is verified for the selected plan.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <ApprovalsTable
                    organizations={waiting}
                    status="unsubmitted"
                    payments={payments.data || []}
                    billingMode={billingMode}
                  />
                </CardContent>
              </Card>
            )}
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Recent decisions</CardTitle>
                <CardDescription>
                  Latest ten processed registrations.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ApprovalsTable
                  organizations={processed.data || []}
                  status="processed"
                  payments={payments.data || []}
                  billingMode={billingMode}
                />
              </CardContent>
            </Card>
          </div>
        )}
      </main>
    </div>
  );
}
