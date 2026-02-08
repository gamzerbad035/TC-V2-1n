import { createClient } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

// GET - Fetch loans pending review
export async function GET(request: Request) {
  try {
    const supabase = await createClient()
    const { searchParams } = new URL(request.url)
    const status = searchParams.get("status") || "pending_approval"
    const orgId = searchParams.get("org_id")

    if (!orgId) {
      return NextResponse.json({ error: "Organization ID is required" }, { status: 400 })
    }

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Verify user is admin of this organization
    const { data: admin } = await supabase
      .from("organization_admins")
      .select("*")
      .eq("organization_id", orgId)
      .eq("user_id", user.id)
      .single()

    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 })
    }

    // Fetch loans with member details and guarantors
    const { data: loans, error } = await supabase
      .from("loans")
      .select(`
        *,
        members!inner (
          id,
          full_name,
          email,
          phone,
          member_number,
          total_savings,
          credit_score
        ),
        loan_guarantors (
          id,
          guarantor_member_id,
          approval_status,
          approved_at,
          rejection_reason,
          members!loan_guarantors_guarantor_member_id_fkey (
            full_name,
            email,
            phone
          )
        ),
        loan_status_history (
          id,
          status,
          changed_by,
          changed_at,
          notes
        )
      `)
      .eq("organization_id", orgId)
      .eq("status", status)
      .order("created_at", { ascending: false })

    if (error) {
      console.error("Error fetching loans:", error)
      return NextResponse.json({ error: "Failed to fetch loans" }, { status: 500 })
    }

    return NextResponse.json({ loans: loans || [] })
  } catch (error) {
    console.error("Error in loans review GET:", error)
    return NextResponse.json({ error: "Failed to fetch loans" }, { status: 500 })
  }
}

// POST - Approve or reject loan
export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const body = await request.json()
    const { loanId, action, notes, organizationId } = body

    if (!loanId || !action || !["approve", "reject"].includes(action) || !organizationId) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    }

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Verify user is admin of this organization
    const { data: admin } = await supabase
      .from("organization_admins")
      .select("*")
      .eq("organization_id", organizationId)
      .eq("user_id", user.id)
      .single()

    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 })
    }

    // Verify loan belongs to organization
    const { data: loan } = await supabase
      .from("loans")
      .select("*, members!inner(id, full_name, email)")
      .eq("id", loanId)
      .eq("organization_id", organizationId)
      .single()

    if (!loan) {
      return NextResponse.json({ error: "Loan not found" }, { status: 404 })
    }

    const newStatus = action === "approve" ? "approved" : "rejected"
    const now = new Date().toISOString()

    // Update loan status
    const { error: updateError } = await supabase
      .from("loans")
      .update({
        status: newStatus,
        approved_at: action === "approve" ? now : null,
        approved_by: action === "approve" ? user.id : null,
        rejection_reason: action === "reject" ? notes : null,
        updated_at: now,
      })
      .eq("id", loanId)

    if (updateError) {
      console.error("Error updating loan:", updateError)
      return NextResponse.json({ error: "Failed to update loan" }, { status: 500 })
    }

    // Record status change
    await supabase.from("loan_status_history").insert({
      loan_id: loanId,
      status: newStatus,
      changed_by: user.id,
      changed_at: now,
      notes,
    })

    // If approved, create repayment schedule
    if (action === "approve") {
      await createRepaymentSchedule(supabase, loan)
    }

    return NextResponse.json({
      success: true,
      message: `Loan ${action === "approve" ? "approved" : "rejected"} successfully`,
    })
  } catch (error) {
    console.error("Error in loan review:", error)
    return NextResponse.json({ error: "Failed to process request" }, { status: 500 })
  }
}

// Helper function to create repayment schedule
async function createRepaymentSchedule(supabase: any, loan: any) {
  const amount = Number(loan.amount)
  const interestRate = Number(loan.interest_rate) / 100
  const termMonths = Number(loan.loan_term_months)

  // Calculate monthly payment
  const monthlyInterestRate = interestRate / 12
  const monthlyPayment =
    (amount * monthlyInterestRate * Math.pow(1 + monthlyInterestRate, termMonths)) /
    (Math.pow(1 + monthlyInterestRate, termMonths) - 1)

  const schedules = []
  let remainingPrincipal = amount

  for (let i = 1; i <= termMonths; i++) {
    const interestPayment = remainingPrincipal * monthlyInterestRate
    const principalPayment = monthlyPayment - interestPayment
    remainingPrincipal -= principalPayment

    const dueDate = new Date(loan.approved_at)
    dueDate.setMonth(dueDate.getMonth() + i)

    schedules.push({
      loan_id: loan.id,
      installment_number: i,
      due_date: dueDate.toISOString(),
      principal_amount: Math.max(0, principalPayment),
      interest_amount: interestPayment,
      total_amount: monthlyPayment,
      remaining_balance: Math.max(0, remainingPrincipal),
      status: "pending",
    })
  }

  await supabase.from("loan_repayment_schedules").insert(schedules)
}
