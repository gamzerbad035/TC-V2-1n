import { createAdminClient } from "@/lib/supabase/server";
/** Remove only an identity whose application accounts have all been removed. */
export async function removeOrphanedAuthUser(userId: string) {
  const db = createAdminClient();
  const checks = await Promise.all(
    ["super_admins", "organization_admins", "cooperative_users", "members"].map(
      (table) =>
        db
          .from(table)
          .select("user_id", { count: "exact", head: true })
          .eq("user_id", userId),
    ),
  );
  if (
    checks.some(
      (result) =>
        result.error || result.count === null || result.count === undefined,
    )
  )
    throw Error("Account links could not be verified");
  if (checks.some((result) => (result.count || 0) > 0)) return false;
  const { error } = await db.auth.admin.deleteUser(userId);
  if (error) throw Error("Authentication account cleanup failed");
  return true;
}
