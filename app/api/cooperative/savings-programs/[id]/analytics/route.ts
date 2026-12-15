import { programmeMode } from "@/lib/programme-mode";
import { NextResponse } from "next/server";
import { staffOwner as cooperativeActor } from "@/lib/staff-owner";
import { createAdminClient } from "@/lib/supabase/server";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const actor = await cooperativeActor();
  if (!actor)
    return NextResponse.json(
      { error: "Administrator required" },
      { status: 403 },
    );
  const { id } = await params;
  const db = createAdminClient();
  const { data: program, error: pError } = await db
    .from("savings_programs")
    .select("*")
    .eq("id", id)
    .eq("organization_id", actor.organizationId)
    .maybeSingle();
  if (pError || !program)
    return NextResponse.json({ error: "Programme not found" }, { status: 404 });
  const mode = await programmeMode(actor.organizationId);
  const [stats, enrollments, contributions] = await Promise.all([
    db.rpc("cooperative_program_statistics", {
      p_org: actor.organizationId,
      p_program: id,
    }),
    db
      .from("member_program_enrollments")
      .select("*,members(id,full_name,email,phone,member_id,status)")
      .eq("organization_id", actor.organizationId)
      .eq("program_id", id)
      .eq("financial_mode", mode)
      .order("enrollment_date", { ascending: false }),
    db
      .from("savings_contributions")
      .select("*,members(full_name,member_id)")
      .eq("organization_id", actor.organizationId)
      .eq("program_id", id)
      .eq("financial_mode", mode)
      .order("contribution_date", { ascending: false })
      .limit(50),
  ]);
  if ([stats, enrollments, contributions].some((r) => r.error))
    return NextResponse.json(
      {
        error:
          "Programme details could not be loaded. Retry without changing your data.",
      },
      { status: 503 },
    );
  const s = stats.data;
  return NextResponse.json({
    analytics: {
      ...program,
      ...s,
      current_participants: s.active_enrollments,
      avg_contribution_per_member: s.total_enrollments
        ? Number(s.total_amount_contributed) / s.total_enrollments
        : 0,
      capacity_percentage: program.max_participants
        ? (100 * s.active_enrollments) / program.max_participants
        : null,
      target_achievement_percentage: program.total_contributions_target
        ? (100 * s.total_amount_contributed) /
          program.total_contributions_target
        : null,
    },
    enrollments: enrollments.data || [],
    recentContributions: contributions.data || [],
    contributionTrends: s.trends || [],
  });
}
