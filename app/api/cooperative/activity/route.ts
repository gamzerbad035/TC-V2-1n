import { loadCooperativeActivity } from "@/lib/cooperative-activity";
import { NextResponse } from "next/server";
import { cooperativeActor } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";
import { cooperativeLogPolicy, csvCell } from "@/lib/cooperative-plans";
export async function GET(request: Request) {
  try {
    const actor = await cooperativeActor();
    if (!actor)
      return NextResponse.json(
        {
          error:
            "Your cooperative session could not be verified. Sign in again.",
        },
        { status: 401 },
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
    let activity;
    try {
      activity = await loadCooperativeActivity(
        actor.organizationId,
        actor.organization.subscription_plan,
        params.get("outcome"),
      );
    } catch {
      return NextResponse.json(
        { error: "Activity could not be loaded. Please retry." },
        { status: 503 },
      );
    }
    const data = activity.events;
    if (exporting) {
      const rows = (data || []).map((e) => ({
        ...e,
        location: JSON.stringify(e.details?.login_location || null),
      })) as unknown as Record<string, unknown>[];
      const cols = [
        "created_at",
        "actor_email",
        "event",
        "outcome",
        "ip_address",
        "ip_source",
        "user_agent",
        "location",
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
    return NextResponse.json(
      { events: data || [], policy },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      {
        error:
          "Cooperative access or activity could not be loaded. Please retry.",
      },
      { status: 503 },
    );
  }
}
