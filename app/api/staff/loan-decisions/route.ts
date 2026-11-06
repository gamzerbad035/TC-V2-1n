import { NextResponse } from "next/server";
import { staffAccess } from "@/lib/staff-access";
import { createAdminClient } from "@/lib/supabase/server";
import { requestMetadata } from "@/lib/console/server";
import { allowAuthRequest } from "@/lib/auth-actions";
import { sendActivityNotification } from "@/lib/activity-sms";
import { z } from "zod";
export async function GET(request: Request) {
  try {
    const { session, denied } = await staffAccess("loans");
    if (denied) return denied;
    const id = new URL(request.url).searchParams.get("loanId");
    if (!z.string().uuid().safeParse(id).success)
      return NextResponse.json(
        { error: "Select a valid loan." },
        { status: 400 },
      );
    const db = createAdminClient(),
      org = session!.organizationId;
    const loan = await db
      .from("loans")
      .select(
        "id,member_id,loan_amount,total_amount,monthly_payment,interest_rate,duration_months,purpose,status,created_at,updated_at,rejection_reason,applicant_address,employment_status,employer_name,monthly_income,guarantor_name,guarantor_phone,guarantor2_name,guarantor2_phone,additional_notes",
      )
      .eq("id", id!)
      .eq("organization_id", org)
      .maybeSingle();
    if (loan.error) throw loan.error;
    if (!loan.data)
      return NextResponse.json({ error: "Loan not found." }, { status: 404 });
    const member = await db
      .from("members")
      .select(
        "member_id,full_name,email,phone,address,occupation,monthly_income,status",
      )
      .eq("id", loan.data.member_id)
      .eq("organization_id", org)
      .maybeSingle();
    if (member.error || !member.data) throw Error("Member unavailable");
    return NextResponse.json(
      { loan: loan.data, member: member.data },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Loan details could not be loaded. Please retry." },
      { status: 503 },
    );
  }
}
const input = z.object({
  requestId: z.string().uuid(),
  loanId: z.string().uuid(),
  action: z.enum(["approve", "reject"]),
  notes: z.string().trim().min(10).max(1000),
  expectedUpdatedAt: z.string().datetime({ offset: true }),
  confirmed: z.literal(true),
});
export async function POST(request: Request) {
  try {
    const { session, denied } = await staffAccess("decide_loans");
    if (denied) return denied;
    const parsed = input.safeParse(await request.json());
    if (!parsed.success)
      return NextResponse.json(
        {
          error:
            "Review the loan details, confirm your decision and provide 10–1,000 characters of notes.",
        },
        { status: 400 },
      );
    if (
      !(await allowAuthRequest(`staff-loan-decision:${session!.staffDbId}`, 30))
    )
      return NextResponse.json(
        { error: "Too many requests. Please wait." },
        { status: 429 },
      );
    const b = parsed.data;
    const { data, error } = await createAdminClient().rpc("decide_staff_loan", {
      p_id: b.requestId,
      p_org: session!.organizationId,
      p_staff: session!.staffDbId,
      p_version: session!.accessVersion || "",
      p_loan: b.loanId,
      p_action: b.action,
      p_notes: b.notes,
      p_expected_updated: b.expectedUpdatedAt,
      p_meta: requestMetadata(request),
    });
    if (error)
      return NextResponse.json(
        {
          error:
            error.code === "P0001"
              ? error.message
              : "Loan decision could not be saved. Refresh before retrying.",
        },
        { status: error.code === "P0001" ? 409 : 503 },
      );
    if (!data?.success || !["approved", "rejected"].includes(data.status))
      throw Error("Unconfirmed decision");
    if (data.member_id)
      await sendActivityNotification({
        org: session!.organizationId,
        member: data.member_id,
        event: b.action === "approve" ? "loan.approved" : "loan.rejected",
        reference: b.loanId,
      });
    return NextResponse.json({
      ...data,
      message:
        b.action === "approve"
          ? "Loan approved. Next: cooperative owner funding review. No funds have moved."
          : "Loan rejected. The member can view the reason.",
    });
  } catch {
    return NextResponse.json(
      { error: "Loan review is temporarily unavailable. Please retry." },
      { status: 503 },
    );
  }
}
