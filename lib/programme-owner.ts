import { sendActivityNotification } from "@/lib/activity-sms";
import { staffOwner } from "@/lib/staff-owner";
import { createAdminClient } from "@/lib/supabase/server";
import { programmeInput } from "@/lib/programme-terms";
import { recordAdminEvent } from "@/lib/console/server";

export const problem = (error: string, status = 400) =>
  Response.json({ error }, { status });
export async function saveProgramme(request: Request, id?: string) {
  try {
    const a = await staffOwner();
    if (!a) return problem("Cooperative administrator required.", 403);
    const db = createAdminClient(),
      archive = request.method === "DELETE",
      body = archive ? {} : await request.json();
    if (
      !body ||
      Array.isArray(body) ||
      typeof body !== "object" ||
      (body.organization_id && body.organization_id !== a.organizationId)
    )
      return problem("Invalid cooperative.", 403);
    let old;
    if (id) {
      const result = await db
        .from("savings_programs")
        .select("*")
        .eq("id", id)
        .eq("organization_id", a.organizationId)
        .maybeSingle();
      if (result.error) throw result.error;
      if (!result.data) return problem("Programme not found.", 404);
      old = result.data;
    }
    let values;
    try {
      values = archive
        ? {
            is_active: false,
            enrollment_open: false,
            metadata: { ...old?.metadata, draft: false },
          }
        : programmeInput(body, old);
    } catch (e) {
      return problem(
        e instanceof Error ? e.message : "Check programme details.",
      );
    }
    const q = db.from("savings_programs");
    const { data, error } = await (
      id
        ? q
            .update({ ...values, updated_at: new Date().toISOString() })
            .eq("id", id)
            .eq("organization_id", a.organizationId)
        : q.insert({
            ...values,
            created_by: a.userId,
            organization_id: a.organizationId,
          })
    )
      .select("*")
      .single();
    if (error?.code === "P0001") return problem(error.message, 409);
    if (error) throw error;
    await recordAdminEvent(
      request,
      a,
      archive
        ? "programme.archived"
        : id
          ? "programme.updated"
          : "programme.created",
      "success",
      { programmeId: data.id },
    );
    await sendActivityNotification({
      org: a.organizationId,
      event: archive
        ? "savings.programme_paused"
        : id
          ? "savings.programme_updated"
          : "savings.programme_created",
      reference: data.id + "-" + data.updated_at,
      programme: data.program_name,
    });
    return Response.json(archive ? { success: true } : data);
  } catch {
    return problem("Unable to save the programme. Refresh and try again.", 503);
  }
}
