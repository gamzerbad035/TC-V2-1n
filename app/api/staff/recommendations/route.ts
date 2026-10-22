import { NextResponse } from "next/server";
import { staffAccess } from "@/lib/staff-access";
import { createAdminClient } from "@/lib/supabase/server";
import { requestMetadata } from "@/lib/console/server";
import { allowAuthRequest } from "@/lib/auth-actions";
export async function POST(request: Request) {
  try {
    const { session, denied } = await staffAccess("recommend");
    if (denied) return denied;
    const body = await request.json();
    if (
      typeof body.loanId !== "string" ||
      !["approve", "reject", "more_information"].includes(
        body.recommendation,
      ) ||
      typeof body.notes !== "string" ||
      body.notes.trim().length < 10 ||
      body.notes.length > 1000
    )
      return NextResponse.json(
        {
          error:
            "Choose a recommendation and provide 10–1000 characters explaining your assessment.",
        },
        { status: 400 },
      );
    if (!(await allowAuthRequest(`staff-recommend:${session!.staffDbId}`, 30)))
      return NextResponse.json(
        { error: "Too many requests. Please wait." },
        { status: 429 },
      );
    const db = createAdminClient();
    const { data: loan, error } = await db
      .from("loans")
      .select("id,status")
      .eq("id", body.loanId)
      .eq("organization_id", session!.organizationId)
      .maybeSingle();
    if (error) throw error;
    if (!loan)
      return NextResponse.json({ error: "Loan not found." }, { status: 404 });
    if (loan.status !== "pending")
      return NextResponse.json(
        {
          error:
            "This loan is no longer pending review. Refresh the loan list.",
        },
        { status: 409 },
      );
    const { error: writeError } = await db
      .from("admin_access_events")
      .insert({
        organization_id: session!.organizationId,
        user_id: session!.staffUserId,
        actor_kind: "cooperative",
        actor_email: session!.email,
        event: "staff.loan_recommendation",
        outcome: "info",
        ...requestMetadata(request),
        details: {
          staff_id: session!.staffDbId,
          role: session!.role,
          loan_id: loan.id,
          recommendation: body.recommendation,
          notes: body.notes.trim(),
        },
      });
    if (writeError) throw writeError;
    return NextResponse.json({
      success: true,
      message:
        "Recommendation submitted for cooperative owner review. The loan and balances have not changed.",
    });
  } catch {
    return NextResponse.json(
      { error: "The recommendation could not be saved. Please retry." },
      { status: 503 },
    );
  }
}
