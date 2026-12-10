import "server-only";
import { cooperativeActor } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";

import {
  businessDatabase,
  businessDatabaseConfigured,
} from "@/lib/business/database";

export async function businessAccess() {
  const actor = await cooperativeActor();
  if (!actor || !businessDatabaseConfigured()) return null;
  const db = businessDatabase();
  const org = actor.organizationId;
  const [owner, entitlement, grant] = await Promise.all([
    createAdminClient()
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
    db
      .from("business_owner_grants")
      .select("user_id")
      .eq("organization_id", org)
      .eq("user_id", actor.userId)
      .maybeSingle(),
  ]);
  if (owner.error || entitlement.error || grant.error)
    throw Error("Business access could not be loaded.");
  return owner.data && grant.data && entitlement.data
    ? { actor, db, org }
    : null;
}
