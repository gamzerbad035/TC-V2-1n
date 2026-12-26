import {
  societyType,
  societyTypes,
  pendingSocietyReview,
} from "@/lib/cac-registration";
import { evidenceSummary } from "@/lib/cac-storage";
import { requirePlatformActor } from "@/lib/console/page-access";
import { createAdminClient } from "@/lib/supabase/server";
import { OwnerNav } from "@/components/owner/owner-nav";
import { PageHeading } from "@/components/console/page-heading";
import { ApprovalsTable } from "@/components/owner/approvals-table";
import { billingMode, platformInvoices } from "@/lib/platform-invoices";
import { registrationReceipts, readyForCheck } from "@/lib/platform-billing";
export const dynamic = "force-dynamic";
export default async function Page() {
  const { user } = await requirePlatformActor();
  const db = createAdminClient();
  const fields =
    "id,name,cooperative_id,email,phone,status,subscription_plan,approved_at,approved_by,rejected_at,rejection_reason,created_at,registration_number,registration_type,date_of_registration,issuing_authority,business_description,social_links,primary_sector,primary_contact_person,address";
  const [pending, approved, rejected, payments, trials] = await Promise.all([
    db
      .from("organizations")
      .select(fields)
      .eq("status", "pending")
      .order("created_at"),
    db
      .from("organizations")
      .select(fields)
      .not("approved_at", "is", null)
      .neq("approved_by", "system_auto_trial")
      .or("admin_created.is.null,admin_created.eq.false")
      .order("approved_at", { ascending: false })
      .limit(10),
    db
      .from("organizations")
      .select(fields)
      .not("rejected_at", "is", null)
      .order("rejected_at", { ascending: false })
      .limit(10),
    platformInvoices(),
    db
      .from("organizations")
      .select(fields)
      .eq("status", "active")
      .eq("approved_by", "system_auto_trial")
      .in("registration_type", Object.keys(societyTypes))
      .order("created_at"),
  ]);
  if (trials.error || pending.error || approved.error || rejected.error)
    throw Error(
      "Unable to load registrations. Refresh before making a decision.",
    );
  const receipt = registrationReceipts(payments, billingMode);
  const ready = await Promise.all(
    [
      ...pending.data.filter((o) => readyForCheck(o, receipt(o))),
      ...trials.data.filter(pendingSocietyReview),
    ].map(async (o) => ({
      ...o,
      evidence: societyType(o.registration_type)
        ? await evidenceSummary(db, o.id).catch(() => null)
        : null,
    })),
  );
  const history = [...approved.data, ...rejected.data]
    .sort(
      (a, b) =>
        Date.parse(b.rejected_at || b.approved_at) -
        Date.parse(a.rejected_at || a.approved_at),
    )
    .slice(0, 10);
  return (
    <div className="min-h-screen">
      <OwnerNav user={user} pendingCount={ready.length} />
      <main className="mx-auto space-y-6 pb-24">
        <PageHeading
          eyebrow="Cooperative onboarding"
          title="Background checks"
          description="Verify each cooperative’s identity, activities and registration documents. Trials can explore the workspace during review. Paid applications appear after payment confirmation."
        />
        {billingMode === "test" && (
          <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            Test mode · Only test payments qualify for paid registration checks.
          </p>
        )}
        <section className="space-y-4">
          <h2 className="text-lg font-semibold">
            Ready for review · {ready.length}
          </h2>
          <ApprovalsTable
            organizations={ready}
            status="pending"
            payments={ready.flatMap((o) => receipt(o) || [])}
            billingMode={billingMode}
          />
        </section>
        <section className="space-y-4">
          <h2 className="text-lg font-semibold">Recent decisions</h2>
          <ApprovalsTable
            organizations={history}
            status="processed"
            payments={history.flatMap((o) => receipt(o) || [])}
            billingMode={billingMode}
          />
        </section>
      </main>
    </div>
  );
}
