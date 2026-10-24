import { redirect } from "next/navigation";
import { staffOwner } from "@/lib/staff-owner";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { CooperativeNav } from "@/components/cooperative/cooperative-nav";
import { MemberSavingsActivity } from "@/components/cooperative/member-savings-activity";
export default async function MemberSavingsPage() {
  const actor = await staffOwner();
  if (!actor) redirect("/auth/login");
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();
  if (!user) redirect("/auth/login");
  const { data: organization, error } = await createAdminClient()
    .from("organizations")
    .select("*")
    .eq("id", actor.organizationId)
    .single();
  if (error || !organization) throw Error("Cooperative details unavailable");
  return (
    <div className="min-h-screen bg-background">
      <CooperativeNav user={user} organization={organization} />
      <main className="mx-auto max-w-6xl space-y-6 p-6">
        <header>
          <h1 className="text-3xl font-semibold">Member savings</h1>
          <p className="mt-2 text-muted-foreground">
            Track members’ personal savings goals, review contributions and
            withdrawals, and record authorized wallet contributions.
          </p>
        </header>
        <MemberSavingsActivity />
      </main>
    </div>
  );
}
