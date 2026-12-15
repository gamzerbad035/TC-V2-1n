import {staffSubscriptionActive} from "@/lib/staff-permissions";
import { redirect } from "next/navigation";
import { staffOwner } from "@/lib/staff-owner";
import { createAdminClient } from "@/lib/supabase/server";
import { CooperativeNav } from "@/components/cooperative/cooperative-nav";
import { CooperativeStaffManagement } from "@/components/cooperative/cooperative-staff-management";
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
  if (error || !org)
    throw Error("Staff management is temporarily unavailable.");
  return (
    <div className="min-h-screen bg-[#f6f7f3]">
      <CooperativeNav organization={org} />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <p className="text-xs uppercase tracking-wider text-teal-700">
          People & access
        </p>
        <h1 className="mt-2 text-3xl font-semibold">
          Staff & responsibilities
        </h1>
        <p className="mb-8 mt-3 text-sm text-slate-500">
          Give each colleague the access they need, with clear accountability.
        </p>
        <CooperativeStaffManagement
          organizationId={org.id}
          cooperativeId={org.cooperative_id}
          currentUserId={actor.userId}
          plan={org.subscription_plan}
        />
      </main>
    </div>
  );
}
