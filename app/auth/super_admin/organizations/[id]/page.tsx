import { BusinessSummary } from "@/components/owner/business-summary";
import { CacReview } from "@/components/owner/cac-review";
import { CooperativePortalEditor } from "@/components/owner/cooperative-portal-editor";
import { notFound } from "next/navigation";
import { requirePlatformActor } from "@/lib/console/page-access";
import { createAdminClient } from "@/lib/supabase/server";
import { OwnerNav } from "@/components/owner/owner-nav";
import { CooperativeProfileEditor } from "@/components/owner/cooperative-profile-editor";
import { CooperativePaymentEditor } from "@/components/owner/cooperative-payment-editor";
import Link from "@/components/shared/navigation-link";
export const dynamic = "force-dynamic";
export default async function CooperativeAdministration({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { user } = await requirePlatformActor();
  const { id } = await params;
  if (!/^[a-f0-9-]{36}$/i.test(id)) notFound();
  const db = createAdminClient();
  const [org, settings, setup, account] = await Promise.all([
    db.from("organizations").select("*").eq("id", id).maybeSingle(),
    db
      .from("paystack_settings")
      .select("public_key,is_enabled,managed_by_platform")
      .eq("organization_id", id)
      .maybeSingle(),
    db
      .from("cooperative_receiving_setup")
      .select("status")
      .eq("organization_id", id)
      .maybeSingle(),
    db
      .from("cooperative_receiving_accounts")
      .select("status,account_number,account_name,bank_name,mode")
      .eq("organization_id", id)
      .maybeSingle(),
  ]);
  if (org.error || settings.error || setup.error || account.error)
    throw Error("Cooperative configuration could not be loaded. Please retry.");
  if (!org.data) notFound();
  return (
    <div className="min-h-screen bg-background">
      <OwnerNav user={user} />
      <main className="mx-auto max-w-4xl p-6 space-y-6">
        <Link
          className="text-sm underline"
          href="/auth/super_admin/organizations"
        >
          Back to cooperatives
        </Link>
        <header>
          <p className="font-mono text-sm text-muted-foreground">
            {org.data.cooperative_id}
          </p>
          <h1 className="text-3xl font-semibold">{org.data.name}</h1>
          <p className="mt-2 text-muted-foreground">
            Profile, payments and account support
          </p>
        </header>
        <CooperativePortalEditor
          id={id}
          subdomain={org.data.portal_subdomain}
          status={org.data.status}
        />
        <BusinessSummary organization={org.data} />
        <CacReview organization={org.data} />
        <CooperativeProfileEditor organization={org.data} />
        <Link
          className="inline-block text-sm underline"
          href={
            "/auth/super_admin/support?q=" +
            encodeURIComponent(org.data.cooperative_id)
          }
        >
          Search members, payment records and account recovery
        </Link>
        <CooperativePaymentEditor
          id={id}
          settings={settings.data}
          setup={
            setup.data?.status ||
            (account.data?.status === "active" ? "active" : "not_started")
          }
          account={account.data?.status === "active" ? account.data : null}
        />
      </main>
    </div>
  );
}
