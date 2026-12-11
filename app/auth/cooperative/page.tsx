import { cooperativeWalletSnapshot } from "@/lib/cooperative-wallet-snapshot";
import { loadCooperativeNotices } from "@/lib/cooperative-notices";
import { ServiceNotices } from "@/components/cooperative/service-notices";
import { RegistrationLinkDisplay } from "@/components/cooperative/registration-link-display";
import {
  businessDatabase,
  businessDatabaseConfigured,
} from "@/lib/business/database";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getAdminSession } from "@/lib/admin-auth";
import { CooperativeNav } from "@/components/cooperative/cooperative-nav";
import { CooperativeOverview } from "@/components/dashboard/overview";
export const dynamic = "force-dynamic";
export default async function CooperativeDashboardPage() {
  const session = await getAdminSession();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login");
  const admin = createAdminClient();
  const { data: org } = await admin
    .from("organizations")
    .select("*")
    .eq("id", session.organizationId)
    .maybeSingle();
  if (!org) redirect("/auth/login");
  const [members, pending, loans, contributions, applications, wallet, recent] =
    await Promise.all([
      admin
        .from("members")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", org.id),
      admin
        .from("members")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", org.id)
        .eq("status", "pending"),
      admin
        .from("loans")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", org.id)
        .in("status", ["active", "disbursed"]),
      admin
        .from("contributions")
        .select("amount")
        .eq("organization_id", org.id),
      admin
        .from("service_applications")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", org.id)
        .eq("status", "pending"),
      cooperativeWalletSnapshot(org.id)
        .then(({ wallet }) => ({ data: wallet, error: null }))
        .catch(() => ({ data: null, error: true })),
      admin
        .from("members")
        .select("id, full_name, member_id, status")
        .eq("organization_id", org.id)
        .order("created_at", { ascending: false })
        .limit(5),
    ]);
  const initialNotices = await loadCooperativeNotices();
  const businessAvailable =
    businessDatabaseConfigured() &&
    (await (async () => {
      try {
        const business = businessDatabase();
        const [entitlement, grant, owner] = await Promise.all([
          business
            .from("business_entitlements")
            .select("plan")
            .eq("organization_id", org.id)
            .gt("valid_until", new Date().toISOString())
            .maybeSingle(),
          business
            .from("business_owner_grants")
            .select("user_id")
            .eq("organization_id", org.id)
            .eq("user_id", user.id)
            .maybeSingle(),
          admin
            .from("organization_admins")
            .select("user_id")
            .eq("organization_id", org.id)
            .eq("user_id", user.id)
            .eq("status", "active")
            .maybeSingle(),
        ]);
        return !!(entitlement.data && grant.data && owner.data);
      } catch {
        return false;
      }
    })());
  return (
    <div className="min-h-screen bg-muted/30">
      <CooperativeNav
        user={user}
        organization={org}
        pendingCount={pending.count || 0}
      />
      <section className="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
        {businessAvailable && (
          <Link
            className="mb-4 inline-block rounded-md bg-primary px-4 py-2 text-primary-foreground"
            href="/business"
          >
            Open Business Operations
          </Link>
        )}
        <ServiceNotices organizationId={org.id} initialData={initialNotices} />
      </section>
      <CooperativeOverview
        organization={org}
        stats={{
          totalMembers: members.count || 0,
          activeLoans: loans.count || 0,
          totalSavings: contributions.error
            ? null
            : contributions.data?.reduce(
                (sum, row) => sum + Number(row.amount || 0),
                0,
              ) || 0,
          pendingApplications: applications.count || 0,
          pendingMembers: pending.count || 0,
          walletBalance: wallet.error ? null : wallet.data!.balance,
        }}
        recentMembers={recent.data || []}
        error={[
          members,
          pending,
          loans,
          contributions,
          applications,
          wallet,
          recent,
        ].some((r) => !!r.error)}
      />
      {org.member_registration_id && (
        <section className="mx-auto max-w-7xl px-4 pb-8 sm:px-6">
          <RegistrationLinkDisplay
            organizationId={org.id}
            memberRegistrationId={org.member_registration_id}
            cooperativeId={org.cooperative_id}
            cooperativeName={org.name}
          />
        </section>
      )}
    </div>
  );
}
