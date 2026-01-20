import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { getStaffSession } from "@/lib/staff-auth"

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params

    console.log("[v0] Loan reject API called for:", id)

    const session = await getStaffSession()
    if (!session) {
      return NextResponse.json({ error: "Unauthorized - Please login" }, { status: 401 })
    }

    if (session.role !== "loan_officer" && session.role !== "admin") {
      return NextResponse.json({ error: "Unauthorized - Insufficient permissions" }, { status: 403 })
    }

    const { rejectionReason, rejection_reason } = await request.json()
    const reason = rejectionReason || rejection_reason

    if (!reason?.trim()) {
      return NextResponse.json({ error: "Rejection reason is required" }, { status: 400 })
    }

    const adminClient = createAdminClient()

    // Get loan details
    const { data: loan, error: loanError } = await adminClient
      .from("loans")
      .select("*, members(full_name)")
      .eq("id", id)
      .single()

    if (loanError || !loan) {
      console.error("[v0] Loan not found:", loanError)
      return NextResponse.json({ error: "Loan not found" }, { status: 404 })
    }

    if (loan.organization_id !== session.organizationId) {
      return NextResponse.json({ error: "Unauthorized - Loan belongs to different organization" }, { status: 403 })
    }

    // Update loan status
    const { error: updateError } = await adminClient
      .from("loans")
      .update({
        status: "rejected",
        rejection_reason: reason,
      })
      .eq("id", id)

    if (updateError) {
      console.error("[v0] Failed to reject loan:", updateError)
      return NextResponse.json({ error: "Failed to reject loan" }, { status: 500 })
    }

    // Log activity with session data
    await adminClient.from("staff_activity_logs").insert({
      staff_name: session.fullName,
      staff_email: session.email,
      staff_role: session.role,
      action: "reject_loan",
      target_type: "loan",
      target_id: id,
      target_name: `Loan for ${loan.members?.full_name}`,
      organization_id: loan.organization_id,
      details: {
        loan_amount: loan.loan_amount,
        rejection_reason: reason,
      },
    })

    console.log("[v0] Loan rejected successfully")
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[v0] Reject Loan Error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
