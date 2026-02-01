import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { getMemberSession } from "@/lib/member-auth"
import { getPaystackCredentials } from "@/lib/paystack"

export const dynamic = "force-dynamic"

export async function POST(request: NextRequest) {
  console.log("[v0] ========== LOAN APPLY API START ==========")
  console.log("[v0] Timestamp:", new Date().toISOString())
  console.log("[v0] Method:", request.method)
  console.log("[v0] URL:", request.url)
  
  // Log headers safely (exclude sensitive ones)
  const safeHeaders: Record<string, string> = {}
  request.headers.forEach((value, key) => {
    if (!key.toLowerCase().includes("cookie") && !key.toLowerCase().includes("authorization")) {
      safeHeaders[key] = value
    } else {
      safeHeaders[key] = "[REDACTED]"
    }
  })
  console.log("[v0] Headers:", safeHeaders)

  try {
    console.log("[v0] Step 1: Getting member session...")
    let session
    try {
      session = await getMemberSession()
    } catch (sessionError) {
      console.error("[v0] Session retrieval error:", sessionError)
      return NextResponse.json({ error: "Session error. Please log in again." }, { status: 401 })
    }
    
    console.log(
      "[v0] Session result:",
      session ? `Found (memberId: ${session.memberId}, cooperativeId: ${session.cooperativeId}, email: ${session.email})` : "NOT FOUND",
    )

    if (!session) {
      console.log("[v0] ABORT: Unauthorized - No session found")
      return NextResponse.json({ error: "Please log in to apply for a loan" }, { status: 401 })
    }
    
    if (!session.memberId) {
      console.log("[v0] ABORT: Session has no memberId")
      return NextResponse.json({ error: "Invalid session. Please log in again." }, { status: 401 })
    }

    console.log("[v0] Parsing request body...")
    const body = await request.json()
    console.log("[v0] Request body parsed successfully")
    console.log("[v0] Body keys:", Object.keys(body))
    console.log("[v0] Body values sample:", {
      loanTypeId: body.loanTypeId,
      amount: body.amount,
      duration: body.duration,
      bankAccountNumber: body.bankAccountNumber ? "***" + body.bankAccountNumber.slice(-4) : "MISSING",
    })

    const {
      loanTypeId,
      amount,
      duration,
      purpose,
      applicantAddress,
      employmentStatus,
      employerName,
      employerAddress,
      monthlyIncome,
      guarantorName,
      guarantorPhone,
      guarantorEmail,
      guarantorAddress,
      guarantorRelationship,
      guarantorOccupation,
      bankAccountNumber,
      bankAccountName,
      bankCode,
      additionalNotes,
    } = body

    console.log("[v0] === VALIDATION PHASE ===")
    console.log("[v0] Check 1 - Basic fields: loanTypeId=", !!loanTypeId, "amount=", !!amount, "duration=", !!duration, "purpose=", !!purpose)
    if (!loanTypeId || !amount || !duration) {
      console.log("[v0] VALIDATION FAILED: Missing basic fields")
      return NextResponse.json({ error: "Loan type, amount, and duration are required" }, { status: 400 })
    }
    
    if (!purpose || purpose.trim() === "") {
      console.log("[v0] VALIDATION FAILED: Missing purpose")
      return NextResponse.json({ error: "Please provide the purpose for this loan" }, { status: 400 })
    }

    console.log("[v0] Check 2 - Address: ", !!applicantAddress)
    if (!applicantAddress) {
      console.log("[v0] VALIDATION FAILED: Missing address")
      return NextResponse.json({ error: "Please provide your current address" }, { status: 400 })
    }

    console.log("[v0] Check 3 - Employment: ", !!employmentStatus)
    if (!employmentStatus) {
      console.log("[v0] VALIDATION FAILED: Missing employment status")
      return NextResponse.json({ error: "Please provide your employment status" }, { status: 400 })
    }

    console.log("[v0] Check 4 - Guarantor: ", !!guarantorName, !!guarantorPhone)
    if (!guarantorName || !guarantorPhone) {
      console.log("[v0] VALIDATION FAILED: Missing guarantor details")
      return NextResponse.json({ error: "Guarantor name and phone are required" }, { status: 400 })
    }

    // Bank details are now optional - Paystack DVA will be generated automatically
    console.log("[v0] Check 5 - Bank details (optional): ", !!bankAccountNumber, !!bankAccountName, !!bankCode)

    console.log("[v0] All validations passed!")
    console.log("[v0] Creating Supabase admin client...")
    const supabase = createAdminClient()

    console.log("[v0] === DATABASE PHASE ===")
    console.log("[v0] Looking up member by ID:", session.memberId)
    const { data: member, error: memberError } = await supabase
      .from("members")
      .select("id, organization_id, full_name, email, phone, status")
      .eq("id", session.memberId)
      .single()

    if (memberError) {
      console.error("[v0] Member lookup error:", memberError.code, memberError.message)
      return NextResponse.json({ error: "Member not found", details: memberError.message }, { status: 404 })
    }
    if (!member) {
      console.error("[v0] Member lookup returned null")
      return NextResponse.json({ error: "Member not found" }, { status: 404 })
    }

    console.log("[v0] Member found:", {
      id: member.id,
      name: member.full_name,
      status: member.status,
      orgId: member.organization_id,
    })

    if (member.status !== "approved" && member.status !== "active") {
      console.log("[v0] Member status check failed:", member.status)
      return NextResponse.json(
        {
          error: "Your membership is not yet approved. Please contact your cooperative administrator.",
        },
        { status: 400 },
      )
    }

    console.log("[v0] Fetching loan type:", loanTypeId)
    const { data: loanType, error: loanTypeError } = await supabase
      .from("loan_types")
      .select("*")
      .eq("id", loanTypeId)
      .eq("organization_id", member.organization_id)
      .single()

    if (loanTypeError || !loanType) {
      console.error("[v0] Loan type lookup error:", loanTypeError?.message)
      return NextResponse.json({ error: "Invalid loan type" }, { status: 400 })
    }

    console.log("[v0] Loan type found:", loanType.name)

    const loanAmount = Number.parseFloat(amount)
    console.log(
      "[v0] Amount validation: requested=",
      loanAmount,
      "min=",
      loanType.min_amount,
      "max=",
      loanType.max_amount,
    )
    if (loanAmount < loanType.min_amount || loanAmount > loanType.max_amount) {
      console.log("[v0] Amount out of range")
      return NextResponse.json(
        {
          error: `Loan amount must be between ₦${loanType.min_amount.toLocaleString()} and ₦${loanType.max_amount.toLocaleString()}`,
        },
        { status: 400 },
      )
    }

    const durationMonths = Number.parseInt(duration)
    console.log(
      "[v0] Duration validation: requested=",
      durationMonths,
      "min=",
      loanType.min_duration_months,
      "max=",
      loanType.max_duration_months,
    )
    if (durationMonths < loanType.min_duration_months || durationMonths > loanType.max_duration_months) {
      console.log("[v0] Duration out of range")
      return NextResponse.json(
        {
          error: `Duration must be between ${loanType.min_duration_months} and ${loanType.max_duration_months} months`,
        },
        { status: 400 },
      )
    }

    console.log("[v0] Checking for existing pending loans...")
    const { data: existingLoans, error: existingLoansError } = await supabase
      .from("loans")
      .select("id")
      .eq("member_id", member.id)
      .eq("status", "pending")

    if (existingLoansError) {
      console.error("[v0] Error checking pending loans:", existingLoansError.message)
    } else if (existingLoans && existingLoans.length > 0) {
      console.log("[v0] Member has existing pending loans:", existingLoans.length)
      return NextResponse.json(
        {
          error: "You already have a pending loan application. Please wait for it to be reviewed.",
        },
        { status: 400 },
      )
    }

    console.log("[v0] Calculating loan details...")
    const interestRate = loanType.interest_rate / 100
    const totalInterest = loanAmount * interestRate * (durationMonths / 12)
    const totalAmount = loanAmount + totalInterest
    const monthlyPayment = totalAmount / durationMonths

    console.log("[v0] Loan calculations:", {
      principal: loanAmount,
      interestRate: loanType.interest_rate + "%",
      totalInterest,
      totalAmount,
      monthlyPayment,
    })

    const loanData = {
      member_id: member.id,
      organization_id: member.organization_id,
      loan_type_id: loanTypeId,
      loan_amount: loanAmount,
      interest_rate: loanType.interest_rate,
      duration_months: durationMonths,
      total_amount: totalAmount,
      monthly_payment: monthlyPayment,
      balance: totalAmount,
      amount_paid: 0,
      purpose: purpose.trim(),
      status: "pending",
      application_date: new Date().toISOString(),
      applicant_address: applicantAddress,
      employment_status: employmentStatus,
      employer_name: employerName || null,
      employer_address: employerAddress || null,
      monthly_income: monthlyIncome ? Number.parseFloat(monthlyIncome) : null,
      guarantor_name: guarantorName,
      guarantor_phone: guarantorPhone,
      guarantor_email: guarantorEmail || null,
      guarantor_address: guarantorAddress || null,
      guarantor_relationship: guarantorRelationship || null,
      guarantor_occupation: guarantorOccupation || null,
      bank_account_number: bankAccountNumber,
      bank_account_name: bankAccountName,
      bank_code: bankCode,
      additional_notes: additionalNotes || null,
    }

    console.log("[v0] Inserting loan application into database...")
    const { data: loan, error: loanError } = await supabase.from("loans").insert(loanData).select().single()

    if (loanError) {
      console.error("[v0] Loan insertion error:", loanError.code, loanError.message)
      console.error("[v0] Full error:", loanError)
      return NextResponse.json({ error: "Failed to submit application: " + loanError.message }, { status: 500 })
    }

    if (!loan) {
      console.error("[v0] Loan insertion returned null")
      return NextResponse.json({ error: "Failed to create loan record" }, { status: 500 })
    }

    console.log("[v0] ✅ LOAN APPLICATION CREATED SUCCESSFULLY!")
    console.log("[v0] New loan ID:", loan.id)
    console.log("[v0] Status:", loan.status)

    // Fetch organization's manual disbursement account settings
    console.log("[v0] Fetching organization disbursement account settings...")
    const { data: orgSettings } = await supabase
      .from("organizations")
      .select("disbursement_account_number, disbursement_account_name, disbursement_bank_name, disbursement_bank_code")
      .eq("id", member.organization_id)
      .single()

    const disbursementAccount = orgSettings ? {
      account_number: orgSettings.disbursement_account_number,
      account_name: orgSettings.disbursement_account_name,
      bank_name: orgSettings.disbursement_bank_name,
      bank_code: orgSettings.disbursement_bank_code,
    } : null

    if (disbursementAccount?.account_number) {
      console.log("[v0] ✅ Manual disbursement account found:", disbursementAccount.account_number)
    } else {
      console.log("[v0] ⚠️ No manual disbursement account configured for organization")
    }

    console.log("[v0] ========== LOAN APPLY API END (SUCCESS) ==========")

    return NextResponse.json({
      success: true,
      loan: {
        ...loan,
        disbursement_account: disbursementAccount,
      },
      message: "Loan application submitted successfully",
    })
  } catch (error) {
    console.error("[v0] ❌ UNCAUGHT EXCEPTION in loan apply API")
    console.error("[v0] Error type:", error instanceof Error ? error.constructor.name : typeof error)
    console.error("[v0] Error message:", error instanceof Error ? error.message : String(error))
    console.error("[v0] Error stack:", error instanceof Error ? error.stack : "N/A")
    console.error("[v0] Full error object:", error)
    console.log("[v0] ========== LOAN APPLY API END (ERROR) ==========")
    return NextResponse.json(
      { error: "Internal server error: " + (error instanceof Error ? error.message : String(error)) },
      { status: 500 },
    )
  }
}
