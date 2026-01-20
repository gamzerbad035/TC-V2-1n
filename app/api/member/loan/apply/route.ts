import { NextResponse } from "next/server"
import { getMemberSession } from "@/lib/member-session"
import { createAdminClient } from "@/lib/supabase/server"

export async function POST(request: Request) {
  try {
    const session = await getMemberSession()
    if (!session) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 })
    }

    const body = await request.json()
    const {
      serviceId,
      loanTypeId,
      loanType,
      amount,
      interestRate,
      durationMonths,
      purpose,
      totalInterest,
      totalRepayment,
      monthlyPayment,
      // Employment details
      employmentStatus,
      employerName,
      employerAddress,
      monthlyIncome,
      // Guarantor 1
      guarantor1Name,
      guarantor1Phone,
      guarantor1Email,
      guarantor1Address,
      guarantor1Relationship,
      guarantor1Occupation,
      // Guarantor 2
      guarantor2Name,
      guarantor2Phone,
      guarantor2Email,
      guarantor2Address,
      guarantor2Relationship,
      guarantor2Occupation,
    } = body

    console.log("[v0] Loan application received:", { session, loanTypeId, amount, purpose })

    // Validate required fields
    if (!amount || amount <= 0) {
      return NextResponse.json({ error: "Invalid loan amount" }, { status: 400 })
    }
    if (!durationMonths || durationMonths < 1) {
      return NextResponse.json({ error: "Invalid loan duration" }, { status: 400 })
    }
    if (!purpose?.trim()) {
      return NextResponse.json({ error: "Purpose is required" }, { status: 400 })
    }
    if (!employmentStatus) {
      return NextResponse.json({ error: "Employment status is required" }, { status: 400 })
    }
    if (!guarantor1Name || !guarantor1Phone || !guarantor1Relationship) {
      return NextResponse.json({ error: "Guarantor 1 details are required" }, { status: 400 })
    }
    if (!guarantor2Name || !guarantor2Phone || !guarantor2Relationship) {
      return NextResponse.json({ error: "Guarantor 2 details are required" }, { status: 400 })
    }

    const supabase = createAdminClient()

    // Get member details
    const { data: member, error: memberError } = await supabase
      .from("members")
      .select("*")
      .eq("id", session.memberDbId)
      .single()

    if (memberError || !member) {
      console.error("[v0] Member not found:", memberError)
      return NextResponse.json({ error: "Member not found" }, { status: 404 })
    }

    console.log("[v0] Member found:", { memberId: member.id, orgId: member.organization_id })

    let loanCode = `LN-${Date.now().toString(36).toUpperCase()}`
    let actualLoanType = loanType || "General Loan"

    if (loanTypeId) {
      const { data: loanTypeData, error: ltError } = await supabase
        .from("loan_types")
        .select("code, name")
        .eq("id", loanTypeId)
        .single()

      if (!ltError && loanTypeData) {
        const timestamp = Date.now().toString(36).toUpperCase()
        loanCode = `${loanTypeData.code}-${timestamp.slice(-6)}`
        actualLoanType = loanTypeData.name
        console.log("[v0] Generated loan code from type:", loanCode)
      }
    }

    // Calculate due date
    const dueDate = new Date()
    dueDate.setMonth(dueDate.getMonth() + durationMonths)

    // Calculate first payment date (next month)
    const nextPaymentDate = new Date()
    nextPaymentDate.setMonth(nextPaymentDate.getMonth() + 1)

    const calculatedTotalRepayment = totalRepayment || amount * (1 + ((interestRate || 0) / 100) * durationMonths)
    const calculatedMonthlyPayment = monthlyPayment || calculatedTotalRepayment / durationMonths

    const { data: loan, error: loanError } = await supabase
      .from("loans")
      .insert({
        organization_id: member.organization_id,
        member_id: member.id,
        loan_type_id: loanTypeId || null,
        service_id: serviceId || null,
        loan_type: actualLoanType,
        loan_amount: amount,
        interest_rate: interestRate || 0,
        duration_months: durationMonths,
        monthly_payment: calculatedMonthlyPayment,
        total_repayment: calculatedTotalRepayment,
        purpose: purpose,
        status: "pending",
        application_date: new Date().toISOString(),
        due_date: dueDate.toISOString(),
        next_payment_date: nextPaymentDate.toISOString(),
        outstanding_balance: calculatedTotalRepayment,
        amount_paid: 0,
        // Employment details
        employment_status: employmentStatus,
        employer_name: employerName || null,
        employer_address: employerAddress || null,
        monthly_income: monthlyIncome || null,
        // Guarantor 1
        guarantor1_name: guarantor1Name,
        guarantor1_phone: guarantor1Phone,
        guarantor1_email: guarantor1Email || null,
        guarantor1_address: guarantor1Address || null,
        guarantor1_relationship: guarantor1Relationship,
        guarantor1_occupation: guarantor1Occupation || null,
        // Guarantor 2
        guarantor2_name: guarantor2Name,
        guarantor2_phone: guarantor2Phone,
        guarantor2_email: guarantor2Email || null,
        guarantor2_address: guarantor2Address || null,
        guarantor2_relationship: guarantor2Relationship,
        guarantor2_occupation: guarantor2Occupation || null,
      })
      .select()
      .single()

    if (loanError) {
      console.error("[v0] Loan creation error:", loanError)
      return NextResponse.json({ error: "Failed to create loan application: " + loanError.message }, { status: 500 })
    }

    console.log("[v0] Loan created successfully:", { loanId: loan.id, loanCode })

    await supabase.from("notifications").insert({
      organization_id: member.organization_id,
      member_id: member.id,
      notification_type: "loan_application",
      title: "New Loan Application",
      message: `${member.full_name} has applied for ${actualLoanType} of ₦${Number(amount).toLocaleString()} (Code: ${loanCode})`,
      related_entity_type: "loan",
      related_entity_id: loan.id,
    })

    return NextResponse.json({
      success: true,
      loan,
      loanCode,
      message: "Loan application submitted successfully",
    })
  } catch (error) {
    console.error("[v0] Loan apply error:", error)
    return NextResponse.json(
      { error: "Internal server error: " + (error instanceof Error ? error.message : "Unknown error") },
      { status: 500 },
    )
  }
}
