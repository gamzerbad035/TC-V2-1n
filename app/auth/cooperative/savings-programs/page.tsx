import { redirect } from "next/navigation";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { CooperativeNav } from "@/components/cooperative/cooperative-nav";
import { SavingsProgramsManager } from "@/components/cooperative/savings-programs-manager";

export const dynamic = "force-dynamic";

export default async function CooperativeSavingsProgramsPage() {
  const supabase = await createClient();
  const adminClient = createAdminClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login");

  const { data: orgAdmin } = await adminClient
    .from("organization_admins")
    .select("organization_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!orgAdmin?.organization_id) redirect("/auth/login");

  const { data: organization } = await adminClient
    .from("organizations")
    .select("*")
    .eq("id", orgAdmin.organization_id)
    .maybeSingle();

  if (!organization) redirect("/auth/login");

  return (
    <div className="min-h-screen bg-background">
      <CooperativeNav
        user={user}
        organization={organization}
        pendingCount={0}
      />
      <main className="container mx-auto p-6">
        <p className="mb-6 text-sm text-muted-foreground">
          Create and manage savings products, their contribution rules and
          enrolment terms. Review member contribution and withdrawal requests on
          the Savings requests page.
        </p>
        <SavingsProgramsManager organizationId={organization.id} />
      </main>
    </div>
  );
}
