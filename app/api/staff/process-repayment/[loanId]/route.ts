import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { getStaffSession, hasPermission } from "@/lib/staff-auth"
import { sendEmail, RepaymentSuccessEmail } from "@/lib/email"
import { render } from "@react-email/render"
export async function POST(request: NextRequest, { params }: { params: Promise<{ loanId: string }> }) {
  try {
    const session = await getStaffSession()
    if (!session || !hasPermission(session.role, ["loan_officer"]))
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 })
    const { loanId } = await params
    const body = await request.json()
    if (typeof body.requestId !== "string" || !/^[0-9a-f-]{36}$/i.test(body.requestId))
      return NextResponse.json({ error: "Request ID required" }, { status: 400 })
    const admin = createAdminClient()
    // Resolve prior requests before recalculating a monthly payment, preserving retry semantics.
    const { data: previous } = await admin
      .from("wallet_repayment_requests")
      .select("result, loan_id, member_id")
      .eq("request_id", body.requestId)
      .maybeSingle()
    const { data: loan } = await admin
      .from("loans")
      .select("id, member_id, monthly_payment, balance")
      .eq("id", loanId)
      .eq("organization_id", session.organizationId)
      .maybeSingle()
    if (!loan) return NextResponse.json({ error: "Loan not found" }, { status: 404 })
    if (previous) {
      if (previous.loan_id !== loanId || previous.member_id !== loan.member_id)
        return NextResponse.json({ error: "Request ID already used" }, { status: 400 })
      return NextResponse.json(previous.result)
    }
    const amount = Math.min(Number(loan.monthly_payment), Number(loan.balance))
    if (!Number.isFinite(amount) || amount <= 0)
      return NextResponse.json({ error: "No payment due" }, { status: 400 })
    const { data, error } = await admin.rpc("repay_member_loan", {
      p_member_id: loan.member_id,
      p_organization_id: session.organizationId,
      p_loan_id: loan.id,
      p_amount: amount,
      p_request_id: body.requestId,
    })
    if (error)
      return NextResponse.json(
        { error: "Unable to process repayment. Check the member balance and loan status." },
        { status: 400 },
      )
    const { data: member } = await admin
      .from("members")
      .select("email, full_name")
      .eq("id", loan.member_id)
      .maybeSingle()
    if (member?.email)
      await sendEmail({
        to: member.email,
        subject: "Loan repayment received",
        html: await render(
          RepaymentSuccessEmail({
            memberName: member.full_name,
            paymentAmount: amount,
            remainingBalance: Number(data.remainingLoanBalance),
            paidDate: new Date().toISOString(),
          }),
        ),
      }).catch(() => console.error("Repayment receipt could not be sent"))
    return NextResponse.json({ ...data, paymentAmount: amount })
  } catch {
    return NextResponse.json({ error: "Unable to process repayment" }, { status: 503 })
  }
}
