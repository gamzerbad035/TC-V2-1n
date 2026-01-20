import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { getStaffSession } from "@/lib/staff-auth"
import { createClient } from "@/lib/supabase/server"

export const dynamic = "force-dynamic"

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  console.log("[v0] ========== LOAN APPROVE API START ==========")
  
  try {
    const { id } = await params

    console.log("[v0] Loan ID:", id)

    let approverName = ""
    let approverEmail = ""
    let approverRole = ""
    let organizationId = ""
    let approverDbId: string | null = null

    // Try staff session first
    const staffSession = await getStaffSession()
    if (staffSession) {
      if (staffSession.role !== "loan_officer" && staffSession.role !== "admin") {
        return NextResponse.json({ error: "Unauthorized - Insufficient permissions" }, { status: 403 })
      }
      approverName = staffSession.fullName
      approverEmail = staffSession.email
      approverRole = staffSession.role
      organizationId = staffSession.organizationId
      approverDbId = staffSession.staffDbId
      console.log("[v0] Using staff session for approval")
    } else {
      // Try cooperative admin session (Supabase Auth)
      const supabase = await createClient()
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        return NextResponse.json({ error: "Unauthorized - Please login" }, { status: 401 })
      }

      const adminClient = createAdminClient()

      // Check if user is an organization admin
      const { data: orgAdmin } = await adminClient
        .from("organization_admins")
        .select("*, organizations(id, name)")
        .eq("user_id", user.id)
        .single()

      if (!orgAdmin) {
        return NextResponse.json({ error: "Unauthorized - Not an admin" }, { status: 403 })
      }

      approverName = orgAdmin.full_name || user.email || "Admin"
      approverEmail = orgAdmin.email || user.email || ""
      approverRole = "cooperative_admin"
      organizationId = orgAdmin.organization_id
      approverDbId = orgAdmin.id
      console.log("[v0] Using cooperative admin session for approval")
    }

    const body = await request.json()
    const { remarks } = body

    const adminClient = createAdminClient()

    // Get loan details with comprehensive fields
    const { data: loan, error: loanError } = await adminClient
      .from("loans")
      .select("*, members(full_name, email), loan_types(interest_rate, interest_type)")
      .eq("id", id)
      .single()

    if (loanError || !loan) {
      console.error("[v0] Loan not found:", loanError)
      return NextResponse.json({ error: "Loan not found" }, { status: 404 })
    }

    // Verify loan belongs to the organization
    if (loan.organization_id !== organizationId) {
      return NextResponse.json({ error: "Unauthorized - Loan belongs to different organization" }, { status: 403 })
    }

    // Calculate total amount with interest
    const interestRate = loan.loan_types?.interest_rate || loan.interest_rate || 0
    const principal = loan.loan_amount
    const months = loan.duration_months

    let totalAmount = principal
    let monthlyPayment = principal / months

    const totalInterest = (principal * interestRate * months) / (100 * 12)
    totalAmount = principal + totalInterest
    monthlyPayment = totalAmount / months

    console.log("[v0] Approving loan - Principal:", principal, "Total:", totalAmount)

    // Update loan status
    const { error: updateError } = await adminClient
      .from("loans")
      .update({
        status: "approved",
        approved_by: approverDbId,
        approved_at: new Date().toISOString(),
        total_amount: totalAmount,
        monthly_payment: monthlyPayment,
        balance: totalAmount,
        interest_rate: interestRate,
      })
      .eq("id", id)

    if (updateError) {
      console.error("[v0] Failed to approve loan:", updateError)
      return NextResponse.json({ error: "Failed to approve loan" }, { status: 500 })
    }

    // Log activity
    await adminClient.from("staff_activity_logs").insert({
      staff_name: approverName,
      staff_email: approverEmail,
      staff_role: approverRole,
      action: "approve_loan",
      target_type: "loan",
      target_id: id,
      target_name: `Loan for ${loan.members?.full_name}`,
      organization_id: loan.organization_id,
      details: {
        loan_amount: principal,
        total_amount: totalAmount,
        duration_months: months,
        monthly_payment: monthlyPayment,
        remarks,
      },
    })

    console.log("[v0] Loan approved successfully by:", approverName)
    console.log("[v0] ========== LOAN APPROVE API END (SUCCESS) ==========")
    return NextResponse.json({ success: true, message: "Loan approved successfully" })
  } catch (error) {
    console.error("[v0] ========== LOAN APPROVE API ERROR ==========")
    console.error("[v0] Error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
