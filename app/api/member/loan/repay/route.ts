import { confirmMemberActionPassword } from "@/lib/member-action-password";
import { sendActivitySMS } from "@/lib/activity-sms";
import { NextResponse } from "next/server";
import { getMemberSession } from "@/lib/member-auth";
import { createAdminClient } from "@/lib/supabase/server";
export async function POST(request: Request) {
  try {
    const session = await getMemberSession();
    if (!session)
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    const { loanId, amount, requestId, password } = await request.json();
    const uuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (
      typeof loanId !== "string" ||
      !uuid.test(loanId) ||
      typeof requestId !== "string" ||
      !uuid.test(requestId) ||
      typeof amount !== "number" ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      Math.abs(amount * 100 - Math.round(amount * 100)) > 0.000001
    )
      return NextResponse.json(
        {
          error:
            "Valid loan, request ID, and positive amount with at most two decimal places required",
        },
        { status: 400 },
      );
    const denied = await confirmMemberActionPassword(session, password);
    if (denied) return denied;
    const { data, error } = await createAdminClient().rpc("repay_member_loan", {
      p_member_id: session.memberId,
      p_organization_id: session.organizationId,
      p_loan_id: loanId,
      p_amount: amount,
      p_request_id: requestId,
    });
    if (error) {
      const known = [
        "Invalid repayment amount",
        "Member not active",
        "Request ID already used",
        "Loan not available for repayment",
        "Repayment exceeds remaining loan balance",
        "Insufficient wallet balance",
        "Cooperative wallet not found",
        "Schedule requires cooperative review.",
        "Repayments are unavailable in test mode.",
      ];
      return NextResponse.json(
        {
          error:
            known.find((message) => error.message.includes(message)) ||
            "Repayment could not be processed. No changes were saved.",
        },
        { status: error.code === "P0001" ? 400 : 503 },
      );
    }
    if (data?.success && !data.replayed)
      await sendActivitySMS({
        org: session.organizationId,
        member: session.memberId,
        event: "loan.repaid",
        reference: requestId,
        amount,
      }).catch(() => console.error("Loan notification unavailable"));
    return NextResponse.json(data);
  } catch {
    return NextResponse.json(
      { error: "Unable to process repayment" },
      { status: 503 },
    );
  }
}
