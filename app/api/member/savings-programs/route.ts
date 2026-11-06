import { programmeMode, programmeMetrics } from "@/lib/programme-mode";
import { createAdminClient } from "@/lib/supabase/server";
import { getMemberSession } from "@/lib/member-auth";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// GET - Fetch member's cooperative savings programs and their enrollments
export async function GET() {
  try {
    const session = await getMemberSession();

    if (!session || !session.memberId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabase = createAdminClient();

    // Get member's organization
    const { data: member } = await supabase
      .from("members")
      .select("organization_id")
      .eq("id", session.memberId)
      .eq("organization_id", session.organizationId)
      .single();

    if (!member) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 });
    }

    // Fetch all savings programs for the cooperative — is_active not status column
    const { data: programs, error: programsError } = await supabase
      .from("savings_programs")
      .select("*")
      .eq("organization_id", member.organization_id)
      .eq("is_active", true)
      .order("created_at", { ascending: false });

    if (programsError) {
      console.error("Error fetching programs:", programsError);
      return NextResponse.json(
        { error: "Failed to fetch programs" },
        { status: 500 },
      );
    }

    // Fetch member's enrollments
    const { data: enrollments, error: enrollmentsError } = await supabase
      .from("member_program_enrollments")
      .select("*")
      .eq("member_id", session.memberId)
      .eq("organization_id", member.organization_id)
      .eq("financial_mode", await programmeMode(session.organizationId));

    if (enrollmentsError)
      return NextResponse.json(
        { error: "Enrolment history unavailable. Please retry." },
        { status: 503 },
      );
    const { data: legacyEnrollments, error: legacyError } =
      (await programmeMode(session.organizationId)) === "test"
        ? { data: [], error: null }
        : await supabase
            .from("savings_program_enrollments")
            .select("*")
            .eq("member_id", session.memberId)
            .eq("organization_id", session.organizationId);
    if (legacyError)
      return NextResponse.json(
        { error: "Enrolment history unavailable" },
        { status: 503 },
      );
    // Map enrollments by program ID for easy lookup
    const enrollmentMap: Record<string, any> = {};
    legacyEnrollments?.forEach((e) => {
      enrollmentMap[e.savings_program_id] = e;
    });
    enrollments?.forEach((e) => {
      enrollmentMap[e.program_id] = {
        ...e,
        status: e.enrollment_status,
        savings_program_id: e.program_id,
        contribution_amount: e.auto_deduct_amount || 0,
        contribution_frequency: e.auto_deduct_frequency || "flexible",
      };
    });

    // Enrich programs with enrollment data
    const enrichedPrograms = (
      await programmeMetrics(supabase, session.organizationId, programs || [])
    ).map((program) => ({
      ...program,
      enrollment: enrollmentMap[program.id] || null,
      isEnrolled: !!enrollmentMap[program.id],
    }));

    return NextResponse.json({
      programs: enrichedPrograms,
      enrollmentCount: Object.keys(enrollmentMap).length,
    });
  } catch (error) {
    console.error("Error in savings programs GET:", error);
    return NextResponse.json(
      { error: "Failed to fetch programs" },
      { status: 500 },
    );
  }
}

// POST - Enroll member in a savings program

export async function POST(request: Request) {
  const session = await getMemberSession();
  if (!session)
    return NextResponse.json(
      { error: "Member login required" },
      { status: 401 },
    );
  try {
    const body = await request.json();
    const amount = Number(body.contributionAmount);
    const org = session.organizationId;
    const db = createAdminClient();
    const { data: program } = await db
      .from("savings_programs")
      .select("id,minimum_contribution,maximum_contribution")
      .eq("id", body.programId)
      .eq("organization_id", org)
      .maybeSingle();
    if (
      !program ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      amount < Number(program.minimum_contribution) ||
      (program.maximum_contribution &&
        amount > Number(program.maximum_contribution))
    )
      return NextResponse.json(
        {
          error:
            "Choose a valid programme and contribution amount within its limits",
        },
        { status: 400 },
      );
    const { data, error } = await db.rpc("enroll_cooperative_program", {
      p_member: session.memberId,
      p_org: org,
      p_program: program.id,
      p_amount: 0,
      p_target: null,
    });
    if (error)
      return NextResponse.json(
        { error: error.code === "P0001" ? error.message : "Unable to enrol" },
        { status: 409 },
      );
    return NextResponse.json({
      ...data,
      message:
        "Enrolled. Fund your programme through a contribution request; scheduled deductions are not automatically enabled.",
    });
  } catch {
    return NextResponse.json(
      { error: "Enrolment unavailable" },
      { status: 503 },
    );
  }
}
