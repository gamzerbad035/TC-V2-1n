import { NextResponse } from "next/server"
import { getStaffSession, hasPermission } from "@/lib/staff-auth"
import { createAdminClient } from "@/lib/supabase/server"
export async function POST(request: Request) {
  try {
    const session = await getStaffSession()
    if (!session || !hasPermission(session.role, ["loan_officer"])) return NextResponse.json({ error: "Unauthorized" }, { status: 403 })
    const { memberId, loanId, amount, requestId } = await request.json()
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    if (![memberId, loanId, requestId].every(value => typeof value === "string" && uuid.test(value)) || typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0) return NextResponse.json({ error: "Member, loan, request ID and positive amount required" }, { status: 400 })
    const { data, error } = await createAdminClient().rpc("repay_member_loan", { p_member_id: memberId, p_organization_id: session.organizationId, p_loan_id: loanId, p_amount: amount, p_request_id: requestId })
    if (error) return NextResponse.json({ error: "Repayment rejected. No changes were saved." }, { status: 400 })
    return NextResponse.json(data)
  } catch { return NextResponse.json({ error: "Unable to process repayment" }, { status: 503 }) }
}
