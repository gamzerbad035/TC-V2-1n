import { sendActivitySMS } from "@/lib/activity-sms";
import { NextResponse } from "next/server";
import { staffOwner as cooperativeActor } from "@/lib/staff-owner";
import { recordAdminEvent } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const actor = await cooperativeActor();
  if (!actor)
    return NextResponse.json(
      { error: "Administrator required" },
      { status: 403 },
    );
  try {
    const { id } = await params;
    const { action, notes } = await request.json();
    if (
      !["approve", "reject"].includes(action) ||
      (notes && typeof notes !== "string")
    )
      return NextResponse.json(
        { error: "Valid approval or rejection required" },
        { status: 400 },
      );
    const { data, error } = await createAdminClient().rpc(
      "review_cooperative_savings_request",
      {
        p_id: id,
        p_org: actor.organizationId,
        p_actor: actor.userId,
        p_action: action,
        p_notes: (notes || "").slice(0, 500),
      },
    );
    if (error)
      return NextResponse.json(
        {
          error:
            error.code === "P0001"
              ? error.message
              : "No changes were saved; please retry",
        },
        { status: 409 },
      );
    if (!data.replayed)
      await recordAdminEvent(
        request,
        actor,
        "savings.request_" + action,
        "success",
        { requestId: id },
      );
    if (!data?.replayed)
      await sendActivitySMS({
        org: actor.organizationId,
        event:
          action === "approve"
            ? "savings.release_approved"
            : "savings.release_rejected",
        reference: id,
      });
    return NextResponse.json(data);
  } catch {
    return NextResponse.json(
      { error: "Savings request unavailable" },
      { status: 503 },
    );
  }
}
