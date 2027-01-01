import type { createAdminClient } from "@/lib/supabase/server";

// One scoped decision for the member workspace and the cooperative register.
// A provider match is evidence. Only a current cooperative approval is verified.
export async function memberIdentityState(
  db: ReturnType<typeof createAdminClient>,
  org: string,
  id: string,
) {
  const current = await db.rpc("member_identity_current", {
    p_org: org,
    p_member: id,
  });
  if (current.error || typeof current.data !== "boolean")
    throw Error("Identity check failed");
  let query = db
    .from("member_identity_reviews")
    .select("state,method,requested_at,expires_at")
    .eq("organization_id", org)
    .eq("member_id", id);
  if (current.data)
    query = query
      .eq("state", "verified")
      .gt("expires_at", new Date().toISOString());
  const { data, error } = await query
    .order("requested_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error || (current.data && !data)) throw Error("Identity record changed");
  const state =
    data?.state === "verified" && !current.data
      ? "expired"
      : data?.state || "new";
  return {
    state,
    method: data?.method === "documents" ? "documents" : undefined,
    expires: data?.expires_at,
    needsPhotos:
      !!data &&
      state === "pending" &&
      (data.method !== "documents" ||
        Date.parse(data.requested_at) + 604800000 <= Date.now()),
  };
}
