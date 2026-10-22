import { loadCooperativeActivity } from "@/lib/cooperative-activity";
import { redirect } from "next/navigation";
import { cooperativeActor } from "@/lib/console/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { CooperativeNav } from "@/components/cooperative/cooperative-nav";
import { CooperativeActivityLog } from "@/components/cooperative/activity-log";
import { PageHeading } from "@/components/console/page-heading";
export const dynamic = "force-dynamic";
export default async function Page() {
  const actor = await cooperativeActor();
  if (!actor) redirect("/auth/login");
  const [
    {
      data: { user },
    },
    { data: org },
  ] = await Promise.all([
    (await createClient()).auth.getUser(),
    createAdminClient()
      .from("organizations")
      .select("*")
      .eq("id", actor.organizationId)
      .single(),
  ]);
  let initialData;
  try {
    initialData = await loadCooperativeActivity(
      actor.organizationId,
      actor.organization.subscription_plan,
    );
  } catch {}
  return (
    <div className="min-h-screen">
      <CooperativeNav user={user || undefined} organization={org} />
      <main className="mx-auto">
        <PageHeading
          eyebrow="Governance & accountability"
          title="Activity history"
          description="Review administrator access, cooperative settings changes and recorded wallet operations."
        />
        <CooperativeActivityLog
          organizationId={actor.organizationId}
          initialData={initialData}
        />
      </main>
    </div>
  );
}
