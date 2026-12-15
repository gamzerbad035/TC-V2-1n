import { platformActor, recordAdminEvent } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";
const fail = (status = 503) =>
  Response.json({ error: "Contacts unavailable." }, { status });
export async function GET(req: Request) {
  try {
    if (!(await platformActor())) return fail(403);
    const q = new URL(req.url).searchParams,
      offset = Number(q.get("offset") || 0);
    if (!Number.isSafeInteger(offset) || offset < 0) return fail(400);
    const db = createAdminClient();
    const lookup =
      q.get("view") === "subscribers"
        ? db
            .from("newsletter_subscribers")
            .select("email,confirmed_at", { count: "exact" })
            .is("unsubscribed_at", null)
            .order("confirmed_at", { ascending: false })
            .order("email")
        : db
            .from("website_enquiries")
            .select("id,email,created_at,message,resolved", { count: "exact" })
            .order("resolved")
            .order("created_at", { ascending: false })
            .order("id");
    const { error, data, count } = await lookup.range(offset, offset + 19);
    return error
      ? fail()
      : Response.json(
          { items: data, count },
          { headers: { "Cache-Control": "private,no-store" } },
        );
  } catch {
    return fail();
  }
}
export async function POST(req: Request) {
  try {
    const actor = await platformActor();
    if (!actor) return fail(403);
    if (!req.headers.get("content-type")?.startsWith("application/json"))
      return fail(400);
    const { id, resolved } = await req.json();
    if (
      typeof resolved !== "boolean" ||
      typeof id !== "string" ||
      !/^[0-9a-f-]{36}$/i.test(id)
    )
      return fail(400);
    const { error } = await createAdminClient()
      .from("website_enquiries")
      .update({ resolved })
      .eq("id", id)
      .select("id")
      .single();
    if (error) return fail();
    await recordAdminEvent(req, actor, "marketing.enquiry", "success", {
      id,
      resolved,
    });
    return Response.json({ ok: true });
  } catch {
    return fail();
  }
}
