import { PageHeading } from "@/components/console/page-heading";
import { redirect } from "next/navigation";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { OwnerNav } from "@/components/owner/owner-nav";
import { OrganizationsList } from "@/components/owner/organizations-list";

export const dynamic = "force-dynamic";

export default async function OrganizationsPage() {
  const supabase = await createClient();
  const adminClient = createAdminClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login");

  const { data: superAdmin } = await adminClient
    .from("super_admins")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!superAdmin) redirect("/auth/login");

  const { data: organizations } = await adminClient
    .from("organizations")
    .select("*")
    .order("created_at", { ascending: false });

  const { data: usage, error: usageError } = await adminClient.rpc(
    "cooperative_member_usage",
    { p_org: null },
  );
  const memberUsage = Object.fromEntries(
    (usage || []).map((r: any) => [r.organization_id, r]),
  );
  return (
    <div className="min-h-screen bg-background">
      <OwnerNav user={user} />

      <main className="container mx-auto p-6">
        <PageHeading
          eyebrow="Platform operations"
          title="Cooperative directory"
          description="Manage societies, subscriptions, member status and plan-capacity usage."
        />

        <Card>
          <CardHeader>
            <CardTitle>All Cooperatives</CardTitle>
            <CardDescription>
              View and manage organization subscriptions
            </CardDescription>
          </CardHeader>
          <CardContent>
            {usageError && (
              <p role="alert" className="mb-4 text-sm text-red-700">
                Member usage could not be loaded. Refresh to retry.
              </p>
            )}
            <OrganizationsList
              organizations={(organizations || []).map((o) =>
                o.scheduled_subscription_start &&
                Date.parse(o.scheduled_subscription_start) <= Date.now()
                  ? {
                      ...o,
                      subscription_plan: o.scheduled_subscription_plan,
                      subscription_start_date: o.scheduled_subscription_start,
                      subscription_end_date: o.scheduled_subscription_end,
                    }
                  : o,
              )}
              memberUsage={memberUsage}
            />
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
