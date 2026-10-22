import { NextResponse } from "next/server";
import { platformActor } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";
export async function GET(request: Request) {
  if (!(await platformActor()))
    return NextResponse.json(
      { error: "Administrator access required" },
      { status: 403 },
    );
  const params = new URL(request.url).searchParams;
  const page = Math.max(
    0,
    Math.min(10000, Number.parseInt(params.get("page") || "0") || 0),
  );
  let q = createAdminClient()
    .from("admin_access_events")
    .select(
      "id,actor_email,actor_kind,organization_id,event,outcome,ip_address,ip_source,user_agent,created_at,details",
      { count: "exact" },
    )
    .order("created_at", { ascending: false })
    .order("id")
    .range(page * 50, page * 50 + 49);
  const kind = params.get("kind");
  if (kind === "platform" || kind === "cooperative")
    q = q.eq("actor_kind", kind);
  const outcome = params.get("outcome");
  if (outcome === "success" || outcome === "failure" || outcome === "info")
    q = q.eq("outcome", outcome);
  const { data, error, count } = await q;
  return error
    ? NextResponse.json(
        { error: "Activity could not be loaded" },
        { status: 503 },
      )
    : NextResponse.json(
        { events: data, total: count, page },
        { headers: { "Cache-Control": "no-store" } },
      );
}
