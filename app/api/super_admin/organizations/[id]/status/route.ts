import { NextResponse } from "next/server";
import { platformActor, recordAdminEvent } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";
import { z } from "zod";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await platformActor();
    if (!actor)
      return NextResponse.json(
        { error: "Platform administrator required." },
        { status: 403 },
      );
    const { id } = await params;
    const body = await request.json();
    if (
      !z.string().uuid().safeParse(id).success ||
      !["active", "paused", "suspended"].includes(body.status) ||
      !["active", "paused", "suspended", "approved"].includes(
        body.previousStatus,
      )
    )
      return NextResponse.json(
        { error: "Invalid status change." },
        { status: 400 },
      );
    // Activation approval/payment checks cannot be bypassed by this status toggle.
    if (
      body.status === "active" &&
      !["paused", "suspended"].includes(body.previousStatus)
    )
      return NextResponse.json(
        { error: "Use background review to activate this cooperative." },
        { status: 409 },
      );
    const r = await createAdminClient()
      .from("organizations")
      .update({ status: body.status })
      .eq("id", id)
      .eq("status", body.previousStatus)
      .select("id")
      .maybeSingle();
    if (r.error) throw Error("Write failed");
    if (!r.data)
      return NextResponse.json(
        { error: "Status has changed. Refresh and retry." },
        { status: 409 },
      );
    await recordAdminEvent(
      request,
      actor,
      "cooperative.status_changed",
      "success",
      {
        organizationId: id,
        previousStatus: body.previousStatus,
        status: body.status,
      },
    );
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json(
      { error: "Cooperative status could not be changed." },
      { status: 503 },
    );
  }
}
