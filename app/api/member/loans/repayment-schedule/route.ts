import { NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { getMemberSession } from "@/lib/member-auth"

export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  try {
    const session = await getMemberSession()

    if (!session || !session.memberId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const loanId = searchParams.get("loanId")

    if (!loanId) {
      return NextResponse.json({ error: "Loan ID is required" }, { status: 400 })
    }

    const supabase = createAdminClient()

    // Verify loan belongs to member
    const { data: loan, error: loanError } = await supabase
      .from("loans")
      .select("*, loan_types(*)")
      .eq("id", loanId)
      .eq("member_id", session.memberId)
      .single()

    if (loanError || !loan) {
      return NextResponse.json({ error: "Loan not found" }, { status: 404 })
    }

    // Get repayment schedule
    const { data: schedule, error: scheduleError } = await supabase
      .from("loan_repayment_schedules")
      .select("*")
      .eq("loan_id", loanId)
      .order("installment_number", { ascending: true })

    if (scheduleError) {
      console.error("Schedule fetch error:", scheduleError)
    }

    // Get repayment history
    const { data: repayments, error: repaymentsError } = await supabase
      .from("repayments")
      .select("*")
      .eq("loan_id", loanId)
      .order("payment_date", { ascending: false })

    if (repaymentsError) {
      console.error("Repayments fetch error:", repaymentsError)
    }

    return NextResponse.json({
      loan,
      schedule: schedule || [],
      repayments: repayments || [],
    })
  } catch (error) {
    console.error("Repayment schedule API error:", error)
    return NextResponse.json(
      { error: "Failed to fetch repayment schedule", details: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    )
  }
}

// Generate repayment schedule if it doesn't exist
export async function POST(request: NextRequest) {
  try {
    const session = await getMemberSession()

    if (!session || !session.memberId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await request.json()
    const { loanId } = body

    if (!loanId) {
      return NextResponse.json({ error: "Loan ID is required" }, { status: 400 })
    }

    const supabase = createAdminClient()

    // Verify loan belongs to member
    const { data: loan, error: loanError } = await supabase
      .from("loans")
      .select("*")
      .eq("id", loanId)
      .eq("member_id", session.memberId)
      .single()

    if (loanError || !loan) {
      return NextResponse.json({ error: "Loan not found" }, { status: 404 })
    }

    // Check if schedule already exists
    const { data: existingSchedule } = await supabase
      .from("loan_repayment_schedules")
      .select("id")
      .eq("loan_id", loanId)
      .limit(1)

    if (existingSchedule && existingSchedule.length > 0) {
      return NextResponse.json({ error: "Schedule already exists" }, { status: 400 })
    }

    // Generate schedule
    const principal = Number(loan.loan_amount)
    const totalAmount = Number(loan.total_amount)
    const months = Number(loan.duration_months)
    const monthlyPayment = totalAmount / months

    const principalPortion = principal / months
    const totalInterest = totalAmount - principal
    const interestPortion = totalInterest / months

    const scheduleItems = []
    let remainingBalance = totalAmount
    const startDate = new Date(loan.disbursement_date || loan.approval_date || loan.application_date)

    for (let i = 1; i <= months; i++) {
      const dueDate = new Date(startDate)
      dueDate.setMonth(dueDate.getMonth() + i)

      remainingBalance -= monthlyPayment

      scheduleItems.push({
        loan_id: loanId,
        organization_id: loan.organization_id,
        member_id: loan.member_id,
        installment_number: i,
        due_date: dueDate.toISOString().split("T")[0],
        principal_amount: principalPortion,
        interest_amount: interestPortion,
        total_amount: monthlyPayment,
        amount_paid: 0,
        balance: Math.max(0, remainingBalance),
        status: "pending",
      })
    }

    // Insert schedule
    const { data: insertedSchedule, error: insertError } = await supabase
      .from("loan_repayment_schedules")
      .insert(scheduleItems)
      .select()

    if (insertError) {
      console.error("Schedule insert error:", insertError)
      return NextResponse.json({ error: "Failed to create schedule" }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      schedule: insertedSchedule,
      message: "Repayment schedule created successfully",
    })
  } catch (error) {
    console.error("Generate schedule API error:", error)
    return NextResponse.json(
      { error: "Failed to generate schedule", details: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    )
  }
}
