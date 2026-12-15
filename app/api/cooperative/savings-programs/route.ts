import { staffOwner } from "@/lib/staff-owner";
import { createAdminClient } from "@/lib/supabase/server";
import { programmeMetrics } from "@/lib/programme-mode";
import { problem, saveProgramme } from "@/lib/programme-owner";
export async function GET(request: Request) {
  try {
    const actor = await staffOwner(),
      org = new URL(request.url).searchParams.get("org_id");
    if (!actor || (org && org !== actor.organizationId))
      return problem("Administrator access required.", 403);
    const db = createAdminClient(),
      { data, error } = await db
        .from("savings_programs")
        .select("*")
        .eq("organization_id", actor.organizationId)
        .order("created_at", { ascending: false });
    if (error) throw error;
    return Response.json(
      await programmeMetrics(db, actor.organizationId, data),
      { headers: { "Cache-Control": "private,no-store" } },
    );
  } catch {
    return problem("Could not load savings programmes.", 503);
  }
}
export async function POST(r: Request) {
  return saveProgramme(r);
}
