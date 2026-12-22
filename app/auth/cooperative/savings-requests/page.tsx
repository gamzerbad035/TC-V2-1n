import { SavingsNavigation } from "@/components/cooperative/savings-navigation";
import { staffOwner } from "@/lib/staff-owner";
import { redirect } from "next/navigation";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { CooperativeNav } from "@/components/cooperative/cooperative-nav";
import { SavingsRequestsManager } from "@/components/cooperative/savings-requests-manager";

export const dynamic = "force-dynamic";

export default async function SavingsRequestsPage() {
  const actor = await staffOwner();
  if (!actor) redirect("/auth/login");
  const adminClient = createAdminClient();
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();
  if (!user) redirect("/auth/login");
  const { data: organization, error } = await adminClient
    .from("organizations")
    .select("*")
    .eq("id", actor.organizationId)
    .single();
  if (error || !organization)
    throw Error("Cooperative details unavailable. Refresh to try again.");
  return (
    <div className="min-h-screen bg-background">
      <CooperativeNav
        user={user}
        organization={organization}
        pendingCount={0}
      />
      <main className="mx-auto max-w-6xl p-4 sm:p-8">
        <SavingsNavigation current="savings-requests" />
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-foreground">
            Programme withdrawals
          </h1>
          <p className="text-muted-foreground">
            Review programme withdrawals. Approving a withdrawal returns the
            funds to the member’s wallet.
          </p>
        </div>
        <SavingsRequestsManager organizationId={organization.id} />
      </main>
    </div>
  );
}
