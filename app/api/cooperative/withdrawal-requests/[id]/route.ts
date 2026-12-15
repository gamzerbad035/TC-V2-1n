import { sendActivitySMS } from "@/lib/activity-sms";
import { NextResponse } from "next/server";
import { cooperativeActor, recordAdminEvent } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await cooperativeActor();
    if (!actor)
      return NextResponse.json(
        { error: "Cooperative administrator required" },
        { status: 401 },
      );
    const body = await request.json();
    if (!body || !["approve", "reject", "disburse"].includes(body.action))
      return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    const id = (await params).id;
    const { data, error } = await createAdminClient().rpc(
      "review_member_savings_release",
      {
        p_org: actor.organizationId,
        p_request: id,
        p_actor: actor.userId,
        p_action: body.action,
        p_reason: body.rejection_reason || body.notes || null,
      },
    );
    if (error)
      return NextResponse.json(
        {
          error:
            error.code === "P0001"
              ? error.message
              : "Savings review unavailable; no changes were made",
        },
        { status: 409 },
      );
    if (!data?.replayed)
      await recordAdminEvent(
        request,
        actor,
        "savings.release." + body.action,
        "success",
        { requestId: id },
      );
    if (!data?.replayed)
      await sendActivitySMS({
        org: actor.organizationId,
        event:
          body.action === "approve"
            ? "savings.release_approved"
            : body.action === "disburse"
              ? "savings.release_disbursed"
              : "savings.release_rejected",
        reference: id,
      });
    return NextResponse.json(data);
  } catch {
    return NextResponse.json(
      { error: "Savings request could not be reviewed. Retry shortly." },
      { status: 503 },
    );
  }
}
