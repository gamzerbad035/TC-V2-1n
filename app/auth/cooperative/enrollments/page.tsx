import { SavingsNavigation } from "@/components/cooperative/savings-navigation";
import { staffOwner } from "@/lib/staff-owner";
import { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { EnrollmentsManager } from "@/components/cooperative/enrollments-manager";
import { CooperativeNav } from "@/components/cooperative/cooperative-nav";

export const metadata: Metadata = {
  title: "Programme enrolments - CoovantaOS",
  description: "View and manage member savings programme enrolments",
};

export const dynamic = "force-dynamic";

export default async function EnrollmentsPage() {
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
      <CooperativeNav user={user} organization={organization} />

      <main className="mx-auto max-w-6xl p-4 sm:p-8">
        <SavingsNavigation current="enrollments" />
        <div className="space-y-6">
          <div>
            <h1 className="text-3xl font-bold">Programme enrolments</h1>
            <p className="text-muted-foreground mt-2">
              Review who joined each savings programme and track contributions.
            </p>
          </div>

          <EnrollmentsManager />
        </div>
      </main>
    </div>
  );
}
