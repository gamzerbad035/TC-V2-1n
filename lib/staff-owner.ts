import { cooperativeActor } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";
import { staffPlan } from "@/lib/staff-permissions";
export async function staffOwner() {
  const actor = await cooperativeActor();
  if (!actor) return null;
  const { data, error } = await createAdminClient()
    .from("organization_admins")
    .select("user_id")
    .eq("organization_id", actor.organizationId)
    .eq("user_id", actor.userId)
    .eq("status", "active")
    .maybeSingle();
  if (error) throw Error("Owner access unavailable");
  return data ? actor : null;
}
export { staffSeatUsage } from "@/lib/staff-seats";
