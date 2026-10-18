import { redirect } from "next/navigation";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { OwnerNav } from "@/components/owner/owner-nav";
import { PlatformOverview } from "@/components/dashboard/overview";
export const dynamic = "force-dynamic";
export default async function OwnerDashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login");
  const admin = createAdminClient();
  const { data: owner } = await admin
    .from("super_admins")
    .select("id")
    .eq("user_id", user.id)
    .eq("status", "active")
    .maybeSingle();
  if (!owner) redirect("/auth/login");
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
