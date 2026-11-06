import { redirect } from "next/navigation";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { cooperativeActor } from "@/lib/console/server";
import { CooperativeNav } from "@/components/cooperative/cooperative-nav";
import { AccountSupport } from "@/components/support/account-support";
export default async function Support() {
  const actor = await cooperativeActor();
  if (!actor) redirect("/auth/login");
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();
  const { data: org, error } = await createAdminClient()
    .from("organizations")
    .select("*")
    .eq("id", actor.organizationId)
    .single();
  if (error || !org) throw Error("Cooperative unavailable");
  return (
    <div className="min-h-screen bg-background">
      <CooperativeNav user={user!} organization={org} />
      <main className="mx-auto max-w-6xl p-6 space-y-6">
        <header>
          <h1 className="text-3xl font-semibold">Member & payment support</h1>
          <p className="mt-2 text-muted-foreground">
            Find your members, review payment status and send secure recovery
            instructions.
          </p>
        </header>
        <AccountSupport platform={false} />
      </main>
    </div>
  );
}
