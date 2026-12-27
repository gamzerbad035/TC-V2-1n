import { loanMessage } from "@/lib/loan-messages";
import { sendActivitySMS } from "@/lib/activity-sms";
import { productQuote } from "@/lib/loan-quote";
import { type NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { getMemberSession } from "@/lib/member-auth";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    // Get member session
    let session;
    try {
      session = await getMemberSession();
    } catch (sessionError) {
      console.error("Session retrieval error:", sessionError);
      return NextResponse.json(
        { error: "Session error. Please log in again." },
        { status: 401 },
      );
    }

    if (!session || !session.memberId || session.requirePasswordChange) {
      return NextResponse.json(
        { error: "Please log in to apply for a loan" },
        { status: 401 },
      );
    }

    // Parse request body
    const body = await request.json();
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

      additionalNotes,
    } = {
      ...body,
      duration: body.duration ?? body.durationMonths,
      guarantorName: body.guarantorName ?? body.guarantor1Name,
      guarantorPhone: body.guarantorPhone ?? body.guarantor1Phone,
      guarantorEmail: body.guarantorEmail ?? body.guarantor1Email,
      applicantAddress: body.applicantAddress ?? body.address,
    };

    // Validate required fields
    if (
      !loanTypeId ||
      !Number.isFinite(Number(amount)) ||
      Number(amount) <= 0 ||
      !Number.isInteger(Number(duration)) ||
      Number(duration) < 1
    ) {
      return NextResponse.json(
        { error: "Loan type, amount, and duration are required" },
        { status: 400 },
      );
    }

    if (!purpose || purpose.trim() === "") {
      return NextResponse.json(
        { error: "Please provide the purpose for this loan" },
        { status: 400 },
      );
    }

    if (!applicantAddress) {
      return NextResponse.json(
        { error: "Please provide your current address" },
        { status: 400 },
      );
    }

    if (!employmentStatus) {
      return NextResponse.json(
        { error: "Please provide your employment status" },
        { status: 400 },
      );
    }

    const supabase = createAdminClient();

    // Fetch member details
    const { data: member, error: memberError } = await supabase
      .from("members")
      .select("id, organization_id, full_name, email, phone, status")
      .eq("id", session.memberId)
      .eq("organization_id", session.organizationId)
      .single();

    if (memberError || !member) {
      return NextResponse.json(
        { error: "Member not found", details: memberError?.message },
        { status: 404 },
      );
    }

    // Check member status
    if (member.status !== "approved" && member.status !== "active") {
      return NextResponse.json(
        {
          error:
            "Your membership is not yet approved. Please contact your cooperative administrator.",
        },
        { status: 400 },
      );
    }

    // Fetch loan type
    const { data: loanType, error: loanTypeError } = await supabase
      .from("loan_types")
      .select("*")
      .eq("id", loanTypeId)
      .eq("status", "active")
      .eq("organization_id", member.organization_id)
      .single();

    if (loanTypeError || !loanType) {
      return NextResponse.json({ error: "Invalid loan type" }, { status: 400 });
    }

    if (
      (loanType.requires_guarantor ||
        Number(loanType.num_guarantors_required) > 0) &&
      (!guarantorName || !guarantorPhone)
    )
      return NextResponse.json(
        { error: "Enter the guarantor’s name and phone number for this loan" },
        { status: 400 },
      );
    if (
      (loanType.interest_type &&
        !["flat", "fixed", "reducing"].includes(loanType.interest_type)) ||
      loanType.requires_collateral
    )
      return NextResponse.json(
        {
          error:
            "Contact your cooperative to review collateral or non-standard terms before applying.",
        },
        { status: 409 },
      );
    if (
      Number(loanType.num_guarantors_required) > 1 &&
      (typeof body.guarantor2Name !== "string" ||
        !body.guarantor2Name.trim() ||
        typeof body.guarantor2Phone !== "string" ||
        body.guarantor2Phone.replace(/\D/g, "").length < 10 ||
        body.guarantor2Phone.replace(/\D/g, "") ===
          String(guarantorPhone).replace(/\D/g, ""))
    )
      return NextResponse.json(
        {
          error:
            "Enter a different second guarantor’s name and valid phone number.",
        },
        { status: 400 },
      );
    if (Number(loanType.min_savings_percent) > 0) {
      const { data: totals, error } = await supabase.rpc(
        "member_dashboard_totals",
        { p_member: session.memberId, p_org: session.organizationId },
      );
      if (error)
        return NextResponse.json(
          { error: "Savings eligibility could not be checked" },
          { status: 503 },
        );
      if (
        Number(totals?.personal_savings || 0) +
          Number(totals?.programme_savings || 0) <
        (Number(amount) * Number(loanType.min_savings_percent)) / 100
      )
        return NextResponse.json(
          {
            error:
              "Your savings do not meet the minimum savings requirement for this loan",
          },
          { status: 400 },
        );
    }
    // Validate loan amount
    const loanAmount = Number(amount);
    if (loanAmount < loanType.min_amount || loanAmount > loanType.max_amount) {
      return NextResponse.json(
        {
          error: `Loan amount must be between ₦${loanType.min_amount.toLocaleString()} and ₦${loanType.max_amount.toLocaleString()}`,
        },
        { status: 400 },
      );
    }

    // Validate duration
    const durationMonths = Number(duration);
    if (
      durationMonths < loanType.min_duration_months ||
      durationMonths > loanType.max_duration_months
    ) {
      return NextResponse.json(
        {
          error: `Duration must be between ${loanType.min_duration_months} and ${loanType.max_duration_months} months`,
        },
        { status: 400 },
      );
    }

    // Check for existing pending loans
    const { data: existingLoans, error: existingLoansError } = await supabase
      .from("loans")
      .select("id")
      .eq("member_id", member.id)
      .eq("status", "pending");

    if (existingLoansError)
      return NextResponse.json(
        { error: "Loan history could not be checked. Retry shortly." },
        { status: 503 },
      );
    if (existingLoans && existingLoans.length > 0) {
      return NextResponse.json(
        {
          error:
            "You already have a pending loan application. Please wait for it to be reviewed.",
        },
        { status: 400 },
      );
    }

    // Calculate loan details
    let quote;
    try {
      quote = productQuote(loanAmount, loanType, durationMonths);
    } catch {
      return NextResponse.json(
        {
          error:
            "The loan terms could not be quoted. Contact your cooperative.",
        },
        { status: 400 },
      );
    }
    if (
      (body.quoteReference !== undefined ||
        quote.feeRate > 0 ||
        quote.method === "reducing") &&
      body.quoteReference !== quote.reference
    )
      return NextResponse.json(
        {
          error:
            "Loan terms have changed. Reopen the application and review the updated repayment estimate.",
        },
        { status: 409 },
      );
    const { totalAmount, monthlyPayment } = quote;

    // Prepare loan data
    const loanData = {
      member_id: member.id,
      organization_id: member.organization_id,
      loan_type_id: loanTypeId,
      loan_amount: loanAmount,
      interest_rate: loanType.interest_rate,
      duration_months: durationMonths,
      pricing_snapshot: {
        ...quote.snapshot,
        instalments: quote.schedule,
        productUpdated: loanType.updated_at,
        guarantorNumbers: [body.guarantorNumber, body.guarantor2Number],
      },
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

      additional_notes: additionalNotes || null,
      guarantor2_name: body.guarantor2Name || null,
      guarantor2_phone: body.guarantor2Phone || null,
    };

    // Insert loan application
    const { data: loan, error: loanError } = await supabase
      .from("loans")
      .insert(loanData)
      .select()
      .single();

    if (loanError?.code === "P0001")
      return NextResponse.json({ error: loanMessage(loanError.message) }, { status: 409 });
    if (loanError?.code === "23505")
      return NextResponse.json(
        {
          error:
            "You already have a pending loan application. Refresh to see its status.",
        },
        { status: 409 },
      );
    if (loanError || !loan) {
      console.error("Loan insertion error:", loanError?.message);
      return NextResponse.json(
        { error: "Failed to submit application. Please refresh and retry." },
        { status: 500 },
      );
    }

    await sendActivitySMS({
      org: member.organization_id,
      member: member.id,
      event: "loan.applied",
      reference: loan.id,
      amount: Number(loan.loan_amount),
    }).catch(() => console.error("Loan notification unavailable"));
    return NextResponse.json({
      success: true,
      loan,
      message:
        "Loan application submitted successfully. Please wait for admin review.",
    });
  } catch (error) {
    console.error(
      "Loan apply API error:",
      error instanceof Error ? error.message : String(error),
    );
    return NextResponse.json(
      {
        error: "Unable to submit your application.",
      },
      { status: 500 },
    );
  }
}
