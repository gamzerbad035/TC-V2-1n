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
      .eq("member_id", session.memberId)
      .eq("organization_id", session.organizationId)
      .order("installment_number", { ascending: true });

    if (scheduleError) {
      console.error("Schedule fetch error:", scheduleError);
    }

    // Get repayment history
    const { data: repayments, error: repaymentsError } = await supabase
      .from("repayments")
      .select("*")
      .eq("loan_id", loanId)
      .eq("organization_id", session.organizationId)
      .order("payment_date", { ascending: false });

    if (repaymentsError) {
      console.error("Repayments fetch error:", repaymentsError);
    }

    if (scheduleError || repaymentsError)
      return NextResponse.json(
        { error: "Schedule or repayment history unavailable." },
        { status: 503 },
      );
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

// Funding creates one immutable schedule in the same transaction as the ledger.
export async function POST() {
  const session = await getMemberSession();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(
    {
      error:
        "Schedules are issued on funding. Ask your cooperative to review a missing schedule.",
    },
    { status: 409 },
  );
}
