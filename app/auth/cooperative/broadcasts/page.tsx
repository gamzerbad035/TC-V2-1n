import {staffSubscriptionActive} from "@/lib/staff-permissions";
import { redirect } from "next/navigation";
import { cooperativeActor } from "@/lib/console/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { CooperativeNav } from "@/components/cooperative/cooperative-nav";
import { PageHeading } from "@/components/console/page-heading";
import { Communications } from "@/components/console/communications";
export const dynamic = "force-dynamic";
export default async function Page() {
  const actor = await cooperativeActor();
  if (!actor) redirect("/auth/login");
  if (!staffSubscriptionActive(actor.organization)) redirect("/auth/cooperative/subscription");
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();
  if (!user) redirect("/auth/login");
  const { data: org } = await createAdminClient()
    .from("organizations")
    .select("*")
    .eq("id", actor.organizationId)
    .single();
  return (
    <div className="min-h-screen bg-slate-50">
      <CooperativeNav user={user} organization={org} />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <PageHeading
          eyebrow="Member engagement"
          title="Member announcements"
          description="Publish timely updates for your cooperative’s members. Available with an active Standard or Premium subscription."
        />
        <Communications scope="members" />
      </main>
    </div>
  );
}
