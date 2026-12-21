import WorkspaceLink from "@/components/shared/navigation-link";
import { cooperativeActor } from "@/lib/console/server";
import { redirect } from "next/navigation";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { CooperativeNav } from "@/components/cooperative/cooperative-nav";
import { ProductsServicesManager } from "@/components/cooperative/products-services-manager";

export const dynamic = "force-dynamic";

export default async function ProductsServicesPage() {
  const actor = await cooperativeActor();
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

      <main className="container mx-auto p-6">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground">
            Loans & services
          </h1>
          <p className="text-muted-foreground">
            Publish terms for members to see in Cooperative offers. Track loans
            in{" "}
            <WorkspaceLink
              href="/auth/cooperative/loans"
              className="font-semibold text-blue-700 underline"
            >
              Loan management
            </WorkspaceLink>
            .
          </p>
        </div>

        <ProductsServicesManager organizationId={organization.id} />
      </main>
    </div>
  );
}
