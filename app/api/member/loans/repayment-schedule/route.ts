import {
  productQuote,
  flatLoanInstallments,
  loanInstallmentDate,
} from "@/lib/loan-quote";
import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { getMemberSession } from "@/lib/member-auth";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const session = await getMemberSession();

    if (!session || !session.memberId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const loanId = searchParams.get("loanId");

    if (!loanId) {
      return NextResponse.json(
        { error: "Loan ID is required" },
        { status: 400 },
      );
    }

    const supabase = createAdminClient();

    // Verify loan belongs to member
    const { data: loan, error: loanError } = await supabase
      .from("loans")
      .select("*, loan_types(*)")
      .eq("id", loanId)
      .eq("member_id", session.memberId)
      .eq("organization_id", session.organizationId)
      .single();

    if (loanError || !loan) {
      return NextResponse.json({ error: "Loan not found" }, { status: 404 });
    }

    // Get repayment schedule
    const { data: schedule, error: scheduleError } = await supabase
      .from("loan_repayment_schedules")
      .select("*")
      .eq("loan_id", loanId)
      .order("installment_number", { ascending: true });

    if (scheduleError) {
      console.error("Schedule fetch error:", scheduleError);
    }

    // Get repayment history
    const { data: repayments, error: repaymentsError } = await supabase
      .from("repayments")
      .select("*")
      .eq("loan_id", loanId)
      .order("payment_date", { ascending: false });

    if (repaymentsError) {
      console.error("Repayments fetch error:", repaymentsError);
    }

    return NextResponse.json({
      loan,
      schedule: schedule || [],
      repayments: repayments || [],
    });
  } catch (error) {
    console.error("Repayment schedule API error:", error);
    return NextResponse.json(
      {
        error: "Failed to fetch repayment schedule",
        details: error instanceof Error ? error.message : String(error),
      },
      { status: 500 },
    );
  }
}

// Generate repayment schedule if it doesn't exist
export async function POST(request: NextRequest) {
  try {
    const session = await getMemberSession();

    if (!session || !session.memberId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { loanId } = body;

    if (!loanId) {
      return NextResponse.json(
        { error: "Loan ID is required" },
        { status: 400 },
      );
    }

    const supabase = createAdminClient();

    // Verify loan belongs to member
    const { data: loan, error: loanError } = await supabase
      .from("loans")
      .select("*")
      .eq("id", loanId)
      .eq("member_id", session.memberId)
      .eq("organization_id", session.organizationId)
      .single();

    if (loanError || !loan) {
      return NextResponse.json({ error: "Loan not found" }, { status: 404 });
    }

    // Check if schedule already exists
    const { data: existingSchedule } = await supabase
      .from("loan_repayment_schedules")
      .select("id")
      .eq("loan_id", loanId)
      .limit(1);

    if (existingSchedule && existingSchedule.length > 0) {
      return NextResponse.json(
        { error: "Schedule already exists" },
        { status: 400 },
      );
    }

    // Generate schedule
    const principal = Number(loan.loan_amount);
    const totalAmount = Number(loan.total_amount);
    const months = Number(loan.duration_months);
    if (
      !["active", "disbursed", "defaulted"].includes(loan.status) ||
      !loan.disbursement_date
    )
      return NextResponse.json(
        {
          error: "A repayment schedule starts after the loan has been funded.",
        },
        { status: 409 },
      );
    const saved = loan.pricing_snapshot;
    const agreed = saved
      ? productQuote(
          principal,
          {
            interest_type: saved.method,
            interest_rate: saved.annualRate,
            processing_fee_percent: saved.feeRate,
          },
          months,
        )
      : null;
    if (
      agreed &&
      (saved.version !== 1 ||
        agreed.totalAmount !== totalAmount ||
        agreed.feeAmount !== saved.feeAmount ||
        agreed.totalInterest !== saved.totalInterest)
    )
      return NextResponse.json(
        { error: "Recorded totals require cooperative review." },
        { status: 409 },
      );
    const rows =
      agreed?.schedule ??
      flatLoanInstallments(principal, totalAmount, months).map((row) => ({
        ...row,
        feeAmount: 0,
      }));
    const scheduleItems = rows.map((item) => {
      return {
        loan_id: loanId,
        organization_id: loan.organization_id,
        member_id: loan.member_id,
        installment_number: item.installmentNumber,
        due_date: loanInstallmentDate(
          loan.disbursement_date,
          item.installmentNumber,
        ),
        principal_amount: item.principalAmount,
        interest_amount: item.interestAmount,
        fee_amount: item.feeAmount,
        total_amount: item.totalAmount,
        amount_paid: 0,
        balance: item.balance,
        status: "pending",
      };
    });

    // Insert schedule
    const { data: insertedSchedule, error: insertError } = await supabase
      .from("loan_repayment_schedules")
      .insert(scheduleItems)
      .select();

    if (insertError) {
      console.error("Schedule insert error:", insertError);
      return NextResponse.json(
        { error: "Failed to create schedule" },
        { status: 500 },
      );
    }

    return NextResponse.json({
      success: true,
      schedule: insertedSchedule,
      message: "Repayment schedule created successfully",
    });
  } catch (error) {
    console.error("Generate schedule API error:", error);
    return NextResponse.json(
      {
        error: "Failed to generate schedule",
        details: error instanceof Error ? error.message : String(error),
      },
      { status: 500 },
    );
  }
}
