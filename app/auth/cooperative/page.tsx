import Link from "@/components/shared/navigation-link";
import { savingsQueue, loanQueue } from "@/lib/cooperative-work-queue";
import { personalSavings } from "@/lib/reporting/load";
import { Promotions } from "@/components/marketing/offers";
import { cooperativeWalletSnapshot } from "@/lib/cooperative-wallet-snapshot";
import { loadCooperativeNotices } from "@/lib/cooperative-notices";
import { ServiceNotices } from "@/components/cooperative/service-notices";
import { RegistrationLinkDisplay } from "@/components/cooperative/registration-link-display";
import { redirect } from "next/navigation";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { getAdminSession } from "@/lib/admin-auth";
import { CooperativeNav } from "@/components/cooperative/cooperative-nav";
import { CooperativeOverview } from "@/components/dashboard/overview";
import {
  registrationSeries,
  addRegistrations,
} from "@/lib/registration-series";
// Return only counts for the chart. Never send the full registration history to a browser.
async function registrationHistory(
  admin: ReturnType<typeof createAdminClient>,
  organizationId: string,
) {
  const now = Date.now(),
    series = registrationSeries(now);
  const start = new Date(series.months[0].start).toISOString();
  const batch = 500;
  for (let offset = 0; ; offset += batch) {
    const { data, error } = await admin
      .from("members")
      .select("created_at")
      .eq("organization_id", organizationId)
      .gte("created_at", start)
      .order("created_at", { ascending: false })
      .order("id")
      .range(offset, offset + batch - 1);
    if (error || !data) return null;
    addRegistrations(series, data, now);
    if (data.length < batch) return series;
  }
}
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
  const snapshot = cooperativeWalletSnapshot(org.id);
  const [
    members,
    pending,
    loans,
    savings,
    applications,
    wallet,
    recent,
    active,
    series,
    withdrawals,
    lending,
    connection,
    alternatives,
    owner,
  ] = await Promise.all([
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
    snapshot
      .then((s) => personalSavings(admin, org.id, s))
      .then((data) => ({ data, error: false }))
      .catch(() => ({ data: null, error: true })),
    admin
      .from("service_applications")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", org.id)
      .eq("status", "pending"),
    snapshot
      .then(({ wallet, mode }) => ({ data: wallet, mode, error: null }))
      .catch(() => ({ data: null, mode: null, error: true })),
    admin
      .from("members")
      .select("id, full_name, member_id, status")
      .eq("organization_id", org.id)
      .order("created_at", { ascending: false })
      .limit(5),
    admin
      .from("members")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", org.id)
      .eq("status", "active"),
    registrationHistory(admin, org.id),
    snapshot
      .then((s) => s.mode)
      .catch(() => null)
      .then((mode) => savingsQueue(admin, org.id, mode)),
    loanQueue(admin, org.id),
    admin
      .from("paystack_settings")
      .select("is_enabled")
      .eq("organization_id", org.id)
      .maybeSingle(),
    admin
      .from("collection_connections")
      .select("id")
      .eq("organization_id", org.id)
      .eq("enabled", true)
      .limit(1),
    admin
      .from("organization_admins")
      .select("user_id")
      .eq("organization_id", org.id)
      .eq("user_id", session.userId)
      .eq("status", "active")
      .maybeSingle(),
  ]);
  const initialNotices = await loadCooperativeNotices();

  return (
    <div className="min-h-screen bg-muted/30">
      <CooperativeNav
        user={user}
        organization={org}
        pendingCount={pending.count || 0}
      />
      <CooperativeOverview
        series={series}
        invite={
          org.member_registration_id && (
            <RegistrationLinkDisplay
              memberRegistrationId={org.member_registration_id}
              cooperativeId={org.cooperative_id}
              cooperativeName={org.name}
            />
          )
        }
        notices={
          <>
            {owner.data &&
              !connection.error &&
              !connection.data?.is_enabled &&
              !alternatives.error &&
              !alternatives.data?.length && (
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-100 bg-blue-50 p-4 text-sm">
                  <div>
                    <p className="font-semibold text-[#062363]">
                      Set up wallet deposits
                    </p>
                    <p className="mt-1 text-slate-600">
                      Connect a merchant account when you’re ready. You can
                      continue using the workspace without keys.
                    </p>
                  </div>
                  <Link
                    className="font-medium text-blue-700"
                    href="/auth/cooperative/settings?tab=payment"
                  >
                    Open payment guide →
                  </Link>
                </div>
              )}
            <Promotions user={user.id} />
            <ServiceNotices
              organizationId={org.id}
              initialData={initialNotices}
            />
          </>
        }
        organization={org}
        stats={{
          queue: { ...withdrawals, ...lending },
          totalMembers: members.error ? null : members.count || 0,
          activeMembers: active.error ? null : active.count || 0,
          activeLoans: loans.error ? null : loans.count || 0,
          totalSavings: savings.data,
          pendingApplications: applications.error
            ? null
            : applications.count || 0,
          pendingMembers: pending.error ? null : pending.count || 0,
          testMode: wallet.mode === "test",
          walletBalance: wallet.error ? null : wallet.data!.balance,
        }}
        recentMembers={recent.error ? null : recent.data || []}
        error={[
          members,
          pending,
          loans,
          savings,
          applications,
          wallet,
          recent,
          active,
        ].some((r) => !!r.error)}
      />
    </div>
  );
}
