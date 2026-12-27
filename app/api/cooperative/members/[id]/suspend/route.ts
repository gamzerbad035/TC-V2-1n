import { cooperativeActor } from "@/lib/console/server";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const { organizationId, reason } = await request.json();

    if (!organizationId) {
      return NextResponse.json(
        { error: "Organization ID required" },
        { status: 400 },
      );
    }

    const actor = await cooperativeActor();
    if (!actor || actor.organizationId !== organizationId)
      return NextResponse.json(
        { error: "Member access denied" },
        { status: 403 },
      );
    const supabase = createAdminClient();

    const { data: updated, error } = await supabase
      .from("members")
      .update({
        status: "suspended",
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("organization_id", actor.organizationId)
      .select("id")
      .maybeSingle();

    if (error) {
      console.error("[Member Suspend] Error:", error);
      return NextResponse.json(
        { error: "Failed to suspend member" },
        { status: 500 },
      );
    }

    if (!updated)
      return NextResponse.json(
        {
          error: "Member record changed or unavailable. Refresh and try again.",
        },
        { status: 409 },
      );
    // Log activity
    await supabase.from("staff_activity_logs").insert({
      organization_id: organizationId,
      action: "Member Suspended",
      action_category: "member_management",
      target_type: "member",
      target_id: id,
      details: { reason },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[Member Suspend] Error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
