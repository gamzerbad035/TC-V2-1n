import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { getMemberSession } from "@/lib/member-auth"
import { getPaystackCredentials } from "@/lib/paystack"

export const dynamic = "force-dynamic"

export async function POST(request: NextRequest) {
  try {
    // Get member session
    let session
    try {
      session = await getMemberSession()
    } catch (sessionError) {
      console.error("[v0] Session retrieval error:", sessionError)
      return NextResponse.json({ error: "Session error. Please log in again." }, { status: 401 })
    }

    if (!session) {
      return NextResponse.json({ error: "Please log in to apply for a loan" }, { status: 401 })
    }
    
    if (!session.memberId) {
      return NextResponse.json({ error: "Invalid session. Please log in again." }, { status: 401 })
    }

    const body = await request.json()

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

    // Validation
    if (!loanTypeId || !amount || !duration) {
      return NextResponse.json({ error: "Loan type, amount, and duration are required" }, { status: 400 })
    }
    
    if (!purpose || purpose.trim() === "") {
      return NextResponse.json({ error: "Please provide the purpose for this loan" }, { status: 400 })
    }

    if (!applicantAddress) {
      return NextResponse.json({ error: "Please provide your current address" }, { status: 400 })
    }

    if (!employmentStatus) {
      return NextResponse.json({ error: "Please provide your employment status" }, { status: 400 })
    }

    if (!guarantorName || !guarantorPhone) {
      return NextResponse.json({ error: "Guarantor name and phone are required" }, { status: 400 })
    }

    // Bank details are optional - funds will be disbursed to member wallet
    const supabase = createAdminClient()

    // Lookup member
    const { data: member, error: memberError } = await supabase
      .from("members")
      .select("id, organization_id, full_name, email, phone, status")
      .eq("id", session.memberId)
      .single()

    if (memberError || !member) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 })
    }

    if (member.status !== "approved" && member.status !== "active") {
      return NextResponse.json(
        {
          error: "Your membership is not yet approved. Please contact your cooperative administrator.",
        },
        { status: 400 },
      )
    }

    // Fetch loan type
    const { data: loanType, error: loanTypeError } = await supabase
      .from("loan_types")
      .select("*")
      .eq("id", loanTypeId)
      .eq("organization_id", member.organization_id)
      .single()

    if (loanTypeError || !loanType) {
      return NextResponse.json({ error: "Invalid loan type" }, { status: 400 })
    }

    const loanAmount = Number.parseFloat(amount)
    if (loanAmount < loanType.min_amount || loanAmount > loanType.max_amount) {
      return NextResponse.json(
        {
          error: `Loan amount must be between ₦${loanType.min_amount.toLocaleString()} and ₦${loanType.max_amount.toLocaleString()}`,
        },
        { status: 400 },
      )
    }

    const durationMonths = Number.parseInt(duration)
    if (durationMonths < loanType.min_duration_months || durationMonths > loanType.max_duration_months) {
      return NextResponse.json(
        {
          error: `Duration must be between ${loanType.min_duration_months} and ${loanType.max_duration_months} months`,
        },
        { status: 400 },
      )
    }

    // Check for existing pending loans
    const { data: existingLoans } = await supabase
      .from("loans")
      .select("id")
      .eq("member_id", member.id)
      .eq("status", "pending")

    if (existingLoans && existingLoans.length > 0) {
      return NextResponse.json(
        {
          error: "You already have a pending loan application. Please wait for it to be reviewed.",
        },
        { status: 400 },
      )
    }

    // Calculate loan details
    const interestRate = loanType.interest_rate / 100
    const totalInterest = loanAmount * interestRate * (durationMonths / 12)
    const totalAmount = loanAmount + totalInterest
    const monthlyPayment = totalAmount / durationMonths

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

    // Insert loan application
    const { data: loan, error: loanError } = await supabase.from("loans").insert(loanData).select().single()

    if (loanError || !loan) {
      console.error("[v0] Loan insertion error:", loanError)
      return NextResponse.json({ error: "Failed to submit application: " + (loanError?.message || "Unknown error") }, { status: 500 })
    }

    // Generate Paystack DVA for loan disbursement (optional - only if Paystack is configured)
    let paystackAccount = null
    
    try {
      const paystackCreds = await getPaystackCredentials(supabase, member.organization_id)
      
      if (paystackCreds?.secretKey) {
        // Create or get Paystack customer
        const customerRes = await fetch("https://api.paystack.co/customer", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${paystackCreds.secretKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email: member.email,
            first_name: member.full_name?.split(" ")[0] || "Member",
            last_name: member.full_name?.split(" ").slice(1).join(" ") || "",
            phone: member.phone || "",
            metadata: {
              member_id: member.id,
              organization_id: member.organization_id,
              loan_id: loan.id,
            },
          }),
        })

        const customerData = await customerRes.json()

        if (customerData.status && customerData.data?.customer_code) {
          // Create dedicated virtual account
          const dvaRes = await fetch("https://api.paystack.co/dedicated_account", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${paystackCreds.secretKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              customer: customerData.data.customer_code,
              preferred_bank: "wema-bank", // or "titan-paystack" for Titan bank
            }),
          })

          const dvaData = await dvaRes.json()

          if (dvaData.status && dvaData.data) {
            paystackAccount = {
              account_number: dvaData.data.account_number,
              account_name: dvaData.data.account_name,
              bank_name: dvaData.data.bank?.name || "Wema Bank",
              bank_code: dvaData.data.bank?.slug || "wema-bank",
              customer_code: customerData.data.customer_code,
              dva_id: dvaData.data.id,
            }

            // Update loan with Paystack account details
            const { error: updateError } = await supabase
              .from("loans")
              .update({
                paystack_account_number: paystackAccount.account_number,
                paystack_account_name: paystackAccount.account_name,
                paystack_bank_name: paystackAccount.bank_name,
                paystack_customer_code: paystackAccount.customer_code,
              })
              .eq("id", loan.id)

            if (updateError) {
              console.error("[v0] Failed to update loan with Paystack details:", updateError)
            }
          }
        }
      }
    } catch (paystackError) {
      // Don't fail the loan application if DVA generation fails
      console.error("[v0] Paystack DVA generation error:", paystackError)
    }

    return NextResponse.json({
      success: true,
      loan: {
        ...loan,
        paystack_account: paystackAccount,
      },
      message: "Loan application submitted successfully" + (paystackAccount ? " with disbursement account" : ""),
    })
  } catch (error) {
    console.error("[v0] Loan apply error:", error)
    return NextResponse.json(
      { error: "Internal server error: " + (error instanceof Error ? error.message : String(error)) },
      { status: 500 },
    )
  }
}
