import { NextResponse } from "next/server";
import { staffOwner } from "@/lib/staff-owner";
import { createAdminClient } from "@/lib/supabase/server";
import { recordAdminEvent } from "@/lib/console/server";
export async function ownerLoanDecision(
  request: Request,
  params: Promise<{ id: string }>,
  action?: string,
) {
  try {
    const actor = await staffOwner();
    if (!actor)
      return NextResponse.json(
        {
          error:
            "Cooperative owner review required. Staff should submit an assessment recommendation.",
        },
        { status: 403 },
      );
    const org = actor.organization;
    if (
      !["active", "trial"].includes(org.subscription_status) ||
      !Number.isFinite(Date.parse(org.subscription_end_date || "")) ||
      Date.parse(org.subscription_end_date!) <= Date.now()
    )
      return NextResponse.json(
        {
          error:
            "Renew your cooperative subscription before making loan decisions.",
        },
        { status: 403 },
      );
    const { id } = await params;
    const body = await request.json();
    const decision = action || body.action;
    const notes = body.notes ?? body.remarks ?? body.rejection_reason ?? "";
    if (
      !["approve", "reject"].includes(decision) ||
      typeof notes !== "string" ||
      notes.length > 1000
    )
      return NextResponse.json(
        { error: "Choose a valid loan decision and notes." },
        { status: 400 },
      );
    const { data, error } = await createAdminClient().rpc(
      "decide_cooperative_loan",
      {
        p_org: actor.organizationId,
        p_loan: id,
        p_actor: actor.userId,
        p_action: decision,
        p_notes: notes,
      },
    );
    if (error)
      return NextResponse.json(
        {
          error:
            error.code === "P0001"
              ? error.message
              : "Decision unavailable; no changes were saved.",
        },
        { status: 409 },
      );
    await recordAdminEvent(request, actor, "loan." + decision, "success", {
      loanId: id,
    });
    return NextResponse.json({
      ...data,
      message:
        decision === "approve"
          ? "Loan approved for separate funding review. No funds have moved."
          : "Loan rejected.",
    });
  } catch {
    return NextResponse.json(
      { error: "Loan review is temporarily unavailable. Please retry." },
      { status: 503 },
    );
  }
}
