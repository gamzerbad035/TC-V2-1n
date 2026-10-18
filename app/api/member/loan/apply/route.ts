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
    if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: "Invalid loan amount" }, { status: 400 })
    }
    if (!Number.isInteger(durationMonths) || durationMonths < 1) {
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

    if (typeof loanTypeId !== "string") return NextResponse.json({ error: "Select a loan product" }, { status: 400 })
    const { data: product } = await supabase.from("loan_types").select("*").eq("id", loanTypeId).eq("organization_id", session.organizationId).eq("status", "active").maybeSingle()
    if (!product || amount < Number(product.min_amount) || amount > Number(product.max_amount) || durationMonths < product.min_duration_months || durationMonths > product.max_duration_months) return NextResponse.json({ error: "Amount or duration is outside this loan product's limits" }, { status: 400 })
    if (product.interest_type && product.interest_type !== "flat") return NextResponse.json({ error: "This loan product requires administrator-assisted application. Contact your cooperative." }, { status: 400 })
    const actualLoanType = product.name
    const loanCode = `LN-${crypto.randomUUID().slice(0, 8).toUpperCase()}`
    const calculatedTotalRepayment = Math.round(amount * (1 + Number(product.interest_rate) / 100 * durationMonths) * 100) / 100
    const calculatedMonthlyPayment = Math.round(calculatedTotalRepayment / durationMonths * 100) / 100
    const nextPaymentDate = new Date()
    nextPaymentDate.setMonth(nextPaymentDate.getMonth() + 1)
    const { data: loan, error: loanError } = await supabase
      .from("loans")
      .insert({
        organization_id: member.organization_id,
        member_id: member.id,
        loan_type_id: loanTypeId || null,
        loan_amount: amount,
        interest_rate: Number(product.interest_rate),
        duration_months: durationMonths,
        monthly_payment: calculatedMonthlyPayment,
        total_amount: calculatedTotalRepayment,
        purpose: purpose,
        status: "pending",
        application_date: new Date().toISOString(),
        next_payment_due_date: nextPaymentDate.toISOString(),
        balance: calculatedTotalRepayment,
        amount_paid: 0,
        // Employment details
        employment_status: employmentStatus,
        employer_name: employerName || null,
        employer_address: employerAddress || null,
        monthly_income: monthlyIncome || null,
        // Guarantor 1
        guarantor_name: guarantor1Name,
        guarantor_phone: guarantor1Phone,
        guarantor_email: guarantor1Email || null,
        // Guarantor 2
        guarantor2_name: guarantor2Name,
        guarantor2_phone: guarantor2Phone,
        guarantor2_email: guarantor2Email || null,
        guarantor2_address: guarantor2Address || null,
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

