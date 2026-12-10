import "server-only";
import { cooperativeActor } from "@/lib/console/server";
import { requestTenant } from "@/lib/tenant-host";
import { cooperativeMfaSatisfied } from "@/lib/cooperative-access";
import { createClient, createAdminClient } from "@/lib/supabase/server";

import {
  businessDatabase,
  businessDatabaseConfigured,
} from "@/lib/business/database";

export async function businessAccess() {
  if (!businessDatabaseConfigured()) return null;
  const tenant = await requestTenant();
  if (tenant?.kind === "business") {
    const native = await createClient();
    const {
      data: { user },
    } = await native.auth.getUser();
    if (
      !user?.email_confirmed_at ||
      user.id !== tenant.owner_id ||
      !(await cooperativeMfaSatisfied(native, user))
    )
      return null;
    const db = businessDatabase();
    const result = await db
      .from("business_entitlements")
      .select("plan")
      .eq("organization_id", tenant.id)
      .gt("valid_until", new Date().toISOString())
      .maybeSingle();
    const grant = await db
      .from("business_owner_grants")
      .select("user_id")
      .eq("organization_id", tenant.id)
      .eq("user_id", user.id)
      .maybeSingle();
    if (result.error || grant.error)
      throw Error("Business access unavailable.");
    return result.data && grant.data
      ? {
          db,
          org: tenant.id,
          actor: {
            organizationId: tenant.id,
            userId: user.id,
            organization: { name: tenant.name },
          },
        }
      : null;
  }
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

export async function cashierAccess() {
  const tenant = await requestTenant();
  if (tenant?.kind !== "business" || !businessDatabaseConfigured()) return null;
  const auth = await createClient(),
    {
      data: { user },
    } = await auth.auth.getUser();
  if (
    !user?.email_confirmed_at ||
    !user.email ||
    !(await cooperativeMfaSatisfied(auth, user))
  )
    return null;
  const db = businessDatabase(),
    org = tenant.id,
    email = user.email.toLowerCase();
  const entitlement = await db
    .from("business_entitlements")
    .select("plan")
    .eq("organization_id", org)
    .gt("valid_until", new Date().toISOString())
    .maybeSingle();
  if (entitlement.error) throw Error("Register unavailable");
  if (!entitlement.data) return null;
  const claim = await db
    .from("business_cashiers")
    .update({ user_id: user.id })
    .eq("organization_id", org)
    .eq("email", email)
    .is("user_id", null);
  if (claim.error) throw Error("Cashier assignment unavailable");
  const grant = await db
    .from("business_cashiers")
    .select("branch_id")
    .eq("organization_id", org)
    .eq("user_id", user.id)
    .eq("email", email)
    .maybeSingle();
  if (grant.error) throw Error("Cashier assignment unavailable");
  return grant.data
    ? { db, org, actor: { userId: user.id }, branch: grant.data.branch_id }
    : null;
}
