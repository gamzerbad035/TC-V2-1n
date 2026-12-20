import { sendActivitySMS } from "@/lib/activity-sms";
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
      notes.length > 1000 ||
      (decision === "reject" && !notes.trim())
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
    if (error) {
      if (error.code !== "P0001")
        console.error("Loan decision failed", {
          code: error.code || "REQUEST_FAILED",
        });
      return NextResponse.json(
        {
          error:
            error.code === "P0001"
              ? error.message
              : error.code === "22P02"
                ? "Invalid loan reference."
                : "Loan review is temporarily unavailable. Please retry.",
        },
        {
          status:
            error.code === "P0001" ? 409 : error.code === "22P02" ? 400 : 503,
        },
      );
    }
    if (!data || !["approved", "rejected"].includes(data.status))
      return NextResponse.json(
        {
          error: "The loan decision could not be confirmed. Refresh and retry.",
        },
        { status: 503 },
      );
    if (!data.replayed) {
      await recordAdminEvent(request, actor, "loan." + decision, "success", {
        loanId: id,
      });
      try {
        const { data: loan } = await createAdminClient()
          .from("loans")
          .select("member_id,loan_amount")
          .eq("id", id)
          .eq("organization_id", actor.organizationId)
          .maybeSingle();
        if (loan)
          await sendActivitySMS({
            org: actor.organizationId,
            member: loan.member_id,
            event: decision === "approve" ? "loan.approved" : "loan.rejected",
            reference: id,
            amount: Number(loan.loan_amount),
          });
      } catch {
        console.error("Loan decision email unavailable");
      }
    }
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
