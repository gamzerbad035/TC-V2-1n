import { platformActor, recordAdminEvent } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";
import {
  CAC_MIMES,
  societyType,
  cacType,
  MAX_CAC_BYTES,
} from "@/lib/cac-registration";
import { CAC_BUCKET, SOCIETY_BUCKET } from "@/lib/cac-storage";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string; kind: string }> },
) {
  const fail = (status: number) =>
    new Response("Document unavailable.", {
      status,
      headers: { "Cache-Control": "private, no-store" },
    });
  try {
    const actor = await platformActor();
    if (!actor) return fail(403);
    const { id, kind } = await context.params;
    if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id))
      return fail(404);
    const db = createAdminClient();
    const org = await db
      .from("organizations")
      .select("id,registration_type")
      .eq("id", id)
      .maybeSingle();
    if (org.error) return fail(503);
    const society = societyType(org.data?.registration_type);
    const type = society ?? cacType(org.data?.registration_type);
    const document = type?.documents.find((d) => d.kind === kind);
    if (!document || !org.data) return fail(404);
    const { data, error } = await db.storage
      .from(society ? SOCIETY_BUCKET : CAC_BUCKET)
      .download(`${org.data.id}/${document.kind}`);
    if (
      error ||
      !data ||
      !data.size ||
      data.size > MAX_CAC_BYTES ||
      !CAC_MIMES.includes(data.type)
    )
      return fail(404);
    const logged = await recordAdminEvent(
      request,
      actor,
      "cooperative.document_download",
      "success",
      { organizationId: id, kind },
    );
    if (!logged) return fail(503);
    const extension =
      data.type === "application/pdf"
        ? "pdf"
        : data.type === "image/png"
          ? "png"
          : "jpg";
    return new Response(data, {
      headers: {
        "Content-Disposition": `attachment; filename="${society ? "Cooperative" : "CAC"}-${document.kind}-${id.slice(0, 8)}.${extension}"`,
        "Content-Type": "application/octet-stream",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "sandbox",
      },
    });
  } catch {
    return fail(503);
  }
}
