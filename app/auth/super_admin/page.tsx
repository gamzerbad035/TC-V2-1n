import { requirePlatformActor } from "@/lib/console/page-access";
import { createAdminClient } from "@/lib/supabase/server";
import { OwnerNav } from "@/components/owner/owner-nav";
import { PlatformOverview } from "@/components/dashboard/overview";
export const dynamic = "force-dynamic";
export default async function OwnerDashboardPage() {
  const { user } = await requirePlatformActor();
  const admin = createAdminClient();
  const [organizations, members, loans] = await Promise.all([
    admin
      .from("organizations")
      .select(
        "id, name, cooperative_id, status, subscription_status, created_at, subscription_end_date",
      )
      .order("created_at", { ascending: false }),
    admin.from("members").select("id", { count: "exact", head: true }),
    admin.from("loans").select("id", { count: "exact", head: true }),
  ]);
  return (
    <div className="min-h-screen bg-muted/30">
      <OwnerNav
        user={user}
        pendingCount={
          organizations.data?.filter((o) => o.status === "pending").length || 0
        }
      />
      <PlatformOverview
        organizations={organizations.data || []}
        members={members.count || 0}
        loans={loans.count || 0}
        error={!!(organizations.error || members.error || loans.error)}
      />
    </div>
  );
}
