import { programmeStatus } from "@/lib/programme-terms";
import { programmeMode, programmeMetrics } from "@/lib/programme-mode";
import { createAdminClient } from "@/lib/supabase/server";
import { getMemberSession } from "@/lib/member-auth";
import { NextResponse } from "next/server";

export async function GET() {
  try {
    const session = await getMemberSession();
    if (!session?.memberId)
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const db = createAdminClient();
    const { data, error } = await db
      .from("savings_programs")
      .select(
        "id,program_name,program_type,description,contribution_frequency,minimum_contribution,maximum_contribution,interest_period,interest_rate,interest_calculation_method,max_participants,lock_in_period_days,maturity_date,auto_deduct_enabled,enrollment_start_date,enrollment_end_date,enrollment_open,is_active,total_contributions_target,member_program_enrollments!left(id)",
      )
      .eq("organization_id", session.organizationId)
      .eq("is_active", true)
      .eq("member_program_enrollments.member_id", session.memberId)
      .eq("member_program_enrollments.organization_id", session.organizationId)
      .eq(
        "member_program_enrollments.financial_mode",
        await programmeMode(session.organizationId),
      )
      .order("created_at", { ascending: false });
    if (error) throw error;
    const rows = await programmeMetrics(db, session.organizationId, data || []);
    return NextResponse.json(
      rows
        .map(({ member_program_enrollments, ...p }) => {
          const isEnrolled = !!member_program_enrollments?.length,
            status = programmeStatus(p);
          return {
            ...p,
            status,
            isEnrolled,
            isFull: status === "Full",
            canJoin: status === "Open" && !isEnrolled,
            spotsRemaining: p.max_participants
              ? Math.max(0, p.max_participants - p.current_participants)
              : null,
          };
        })
        .filter(
          (p) =>
            p.isEnrolled || ["Open", "Full", "Scheduled"].includes(p.status),
        ),
      { headers: { "Cache-Control": "private,no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Programmes unavailable" },
      { status: 503 },
    );
  }
}
