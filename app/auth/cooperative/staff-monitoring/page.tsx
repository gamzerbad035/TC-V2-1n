import {staffSubscriptionActive} from "@/lib/staff-permissions";
import { redirect } from "next/navigation";
import { staffOwner } from "@/lib/staff-owner";
import { createAdminClient } from "@/lib/supabase/server";
import { CooperativeNav } from "@/components/cooperative/cooperative-nav";
import { StaffWorkspace } from "@/components/staff/staff-workspace";
export const dynamic = "force-dynamic";
export default async function Page() {
  const actor = await staffOwner();
  if (!actor) redirect("/auth/login");
  if (!staffSubscriptionActive(actor.organization)) redirect("/auth/cooperative/subscription");
  const { data: org, error } = await createAdminClient()
    .from("organizations")
    .select(
      "id,name,slug,cooperative_id,subscription_plan,email,subscription_status,status,created_at,updated_at",
    )
    .eq("id", actor.organizationId)
    .single();
  if (error || !org) throw Error("Cooperative unavailable.");
  return (
    <div className="min-h-screen bg-[#f6f7f3]">
      <CooperativeNav organization={org} />
      <StaffWorkspace
        section="audit"
        role="admin"
        name={actor.name}
        organizationName={org.name}
        endpoint="/api/cooperative/staff/activity"
        ownerView
      />
    </div>
  );
}
