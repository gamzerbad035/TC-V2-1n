import { NextResponse } from "next/server";
import { cooperativeActor } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";
import { cooperativeLogPolicy, csvCell } from "@/lib/cooperative-plans";
export async function GET(request: Request) {
  const actor = await cooperativeActor();
  if (!actor)
    return NextResponse.json(
      { error: "Administrator required" },
      { status: 403 },
    );
  const policy = cooperativeLogPolicy(actor.organization.subscription_plan);
  const params = new URL(request.url).searchParams;
  const exporting = params.get("format") === "csv";
  if (exporting && !policy.export)
    return NextResponse.json(
      {
        error: "Activity export is available on Premium",
        upgradeRequired: true,
      },
      { status: 403 },
    );
  const since = new Date(Date.now() - policy.days * 86400000).toISOString();
  const db = createAdminClient();
  let q = db
    .from("admin_access_events")
    .select(
      policy.filters
        ? "id,event,outcome,actor_email,created_at,ip_address,ip_source,user_agent"
        : "id,event,outcome,actor_email,created_at",
    )
    .eq("organization_id", actor.organizationId)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(policy.limit);
  const outcome = params.get("outcome");
  if (policy.filters && ["success", "failure", "info"].includes(outcome || ""))
    q = q.eq("outcome", outcome);
  const { data, error } = await q;
  if (error)
    return NextResponse.json(
      { error: "Activity could not be loaded" },
      { status: 503 },
    );
  if (exporting) {
    const rows = (data || []) as unknown as Record<string, unknown>[];
    const cols = [
      "created_at",
      "actor_email",
      "event",
      "outcome",
      "ip_address",
      "ip_source",
    ];
    return new Response(
      [
        cols.join(","),
        ...rows.map((row) => cols.map((c) => csvCell(row[c])).join(",")),
      ].join("\r\n"),
      {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition":
            'attachment; filename="cooperative-activity.csv"',
          "Cache-Control": "no-store",
        },
      },
    );
  }
  return NextResponse.json({ events: data || [], policy });
}
