import { createAdminClient } from "@/lib/supabase/server";
import { staffPlan } from "@/lib/staff-permissions";
export async function staffSeatUsage(org: string, plan: string) {
  const db = createAdminClient();
  const [owners, staff] = await Promise.all([
    db
      .from("organization_admins")
      .select("user_id")
      .eq("organization_id", org)
      .eq("status", "active"),
    db
      .from("cooperative_users")
      .select("id,user_id,is_primary_admin,permissions")
      .eq("organization_id", org)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true }),
  ]);
  if (owners.error || staff.error)
    throw Error("Staff access is temporarily unavailable.");
  const ownerIds = new Set((owners.data || []).map((row) => row.user_id));
  const rows = (staff.data || []).filter(
    (row) =>
      !row.is_primary_admin &&
      !row.permissions?.retired &&
      !ownerIds.has(row.user_id),
  );
  const limit = staffPlan(plan).maxSeats;
  return {
    ownerUserIds: [...ownerIds],
    used: ownerIds.size + rows.length,
    limit,
    allowedIds: rows
      .slice(0, limit === null ? undefined : Math.max(0, limit - ownerIds.size))
      .map((row) => row.id),
  };
}
