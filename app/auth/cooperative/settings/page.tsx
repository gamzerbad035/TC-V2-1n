import { staffOwner } from "@/lib/staff-owner";
import { redirect } from "next/navigation";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { CooperativeSettingsForm } from "@/components/cooperative/cooperative-settings-form";
import { CooperativeNav } from "@/components/cooperative/cooperative-nav";

export const dynamic = "force-dynamic";

export default async function CooperativeSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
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
      <main className="container mx-auto p-6">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground">
            Cooperative Settings
          </h1>
          <p className="text-muted-foreground">
            Manage your profile, policies, payment connection and account
            security.
          </p>
        </div>
        <CooperativeSettingsForm
          initialTab={(await searchParams).tab}
          organization={organization}
        />
      </main>
    </div>
  );
}
