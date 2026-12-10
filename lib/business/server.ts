import "server-only";
import { cooperativeActor } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";

export async function businessAccess() {
  const actor = await cooperativeActor();
  if (!actor) return null;
  const db = createAdminClient();
  const org = actor.organizationId;
  const [owner, entitlement] = await Promise.all([
    db
      .from("organization_admins")
      .select("user_id")
      .eq("user_id", actor.userId)
      .eq("organization_id", org)
      .eq("status", "active")
      .maybeSingle(),
    db
      .from("business_entitlements")
      .select("plan")
      .eq("organization_id", org)
      .gt("valid_until", new Date().toISOString())
      .maybeSingle(),
  ]);
  if (owner.error || entitlement.error)
    throw Error("Business access could not be loaded.");
  return owner.data && entitlement.data ? { actor, db, org } : null;
}
