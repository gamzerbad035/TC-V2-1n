import { staffOwner } from "@/lib/staff-owner";
import { ownerLoanDecision } from "@/lib/owner-loan-decision";
import { createAdminClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

// GET - Fetch loans pending review
export async function GET(request: Request) {
  try {
    const actor = await staffOwner();
    if (!actor)
      return NextResponse.json(
        { error: "Cooperative owner review required" },
        { status: 403 },
      );
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status") || "pending";
    const orgId = actor.organizationId;
    if (searchParams.get("org_id") && searchParams.get("org_id") !== orgId)
      return NextResponse.json(
        { error: "Organization mismatch" },
        { status: 403 },
      );
    const supabase = createAdminClient();

    // Fetch loans with member details and guarantors
    const { data: loans, error } = await supabase
      .from("loans")
      .select(
        "*, members(id,full_name,email,phone,member_id), loan_guarantor_approvals(*), loan_status_history(*)",
      )
      .eq("organization_id", orgId)
      .eq("status", status === "pending_approval" ? "pending" : status)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Error fetching loans:", error);
      return NextResponse.json(
        { error: "Failed to fetch loans" },
        { status: 500 },
      );
    }

    return NextResponse.json({
      loans: (loans || []).map((l) => ({
        ...l,
        amount: l.loan_amount,
        loan_term_months: l.duration_months,
        loan_guarantors: l.loan_guarantor_approvals || [],
      })),
    });
  } catch (error) {
    console.error("Error in loans review GET:", error);
    return NextResponse.json(
      { error: "Failed to fetch loans" },
      { status: 500 },
    );
  }
}

// POST - Approve or reject loan

export async function POST(request: Request) {
  try {
    const body = await request.clone().json();
    if (typeof body.loanId !== "string" || !body.loanId)
      return NextResponse.json(
        { error: "Valid loan reference required" },
        { status: 400 },
      );
    return ownerLoanDecision(request, Promise.resolve({ id: body.loanId }));
  } catch {
    return NextResponse.json(
      { error: "Valid loan review required" },
      { status: 400 },
    );
  }
}
