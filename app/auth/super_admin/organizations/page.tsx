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

  return (
    <div className="min-h-screen bg-background">
      <OwnerNav user={user} />

      <main className="container mx-auto p-6">
        <PageHeading
          eyebrow="Platform operations"
          title="Cooperative directory"
          description="Manage registered societies, account status and subscription details."
        />

        <Card>
          <CardHeader>
            <CardTitle>All Cooperatives</CardTitle>
            <CardDescription>
              View and manage organization subscriptions
            </CardDescription>
          </CardHeader>
          <CardContent>
            <OrganizationsList organizations={organizations || []} />
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
