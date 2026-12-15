import { CooperativeInbox } from "@/components/cooperative/inbox";
import { redirect } from "next/navigation";

import { staffOwner as cooperativeActor } from "@/lib/staff-owner";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { CooperativeNav } from "@/components/cooperative/cooperative-nav";
export default async function Page() {
  const actor = await cooperativeActor();
  if (!actor) redirect("/auth/login");
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();
  const { data: org } = await createAdminClient()
    .from("organizations")
    .select("*")
    .eq("id", actor.organizationId)
    .single();
  if (!org) throw Error("Cooperative unavailable");
  return (
    <div className="min-h-screen bg-slate-50">
      <CooperativeNav user={user!} organization={org} />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 ">
        <CooperativeInbox />
      </main>
    </div>
  );
}
