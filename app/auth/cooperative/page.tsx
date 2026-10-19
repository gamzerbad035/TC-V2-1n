import { visibleAnnouncements, consoleSettings } from "@/lib/console/server";
import { AnnouncementsFeed } from "@/components/console/announcements-feed";
import { RegistrationLinkDisplay } from "@/components/cooperative/registration-link-display";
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
      admin
        .from("cooperative_wallets")
        .select("balance")
        .eq("organization_id", org.id)
        .maybeSingle(),
      admin
        .from("members")
        .select("id, full_name, member_id, status")
        .eq("organization_id", org.id)
        .order("created_at", { ascending: false })
        .limit(5),
    ]);
  const [noticesResult, settingsResult] = await Promise.allSettled([
    visibleAnnouncements("platform"),
    consoleSettings(),
  ]);
  const notices =
    noticesResult.status === "fulfilled" ? noticesResult.value : [];
  const settings =
    settingsResult.status === "fulfilled" ? settingsResult.value : null;
  const noticeError =
    noticesResult.status === "rejected" || settingsResult.status === "rejected";

  return (
    <div className="min-h-screen bg-muted/30">
      <CooperativeNav
        user={user}
        organization={org}
        pendingCount={pending.count || 0}
      />
      <section className="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
        {noticeError && (
          <p
            role="alert"
            className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
          >
            Service notices could not be loaded. Refresh this page to retry.
          </p>
        )}
        <AnnouncementsFeed
          announcements={notices}
          maintenanceNotice={settings?.maintenance_notice}
        />
      </section>
      <CooperativeOverview
        organization={org}
        stats={{
          totalMembers: members.count || 0,
          activeLoans: loans.count || 0,
          totalSavings:
            contributions.data?.reduce(
              (sum, row) => sum + Number(row.amount || 0),
              0,
            ) || 0,
          pendingApplications: applications.count || 0,
          pendingMembers: pending.count || 0,
          walletBalance: Number(wallet.data?.balance || 0),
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
