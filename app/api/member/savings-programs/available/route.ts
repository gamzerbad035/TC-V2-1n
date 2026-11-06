import { savingsDay } from "@/lib/savings-goal";
import { programmeMode, programmeMetrics } from "@/lib/programme-mode";
import { createAdminClient } from "@/lib/supabase/server";
import { getMemberSession } from "@/lib/member-auth";
import { NextResponse } from "next/server";

export async function GET() {
  try {
    console.log("[v0] Available programs API called");
    const session = await getMemberSession();

    if (!session || !session.memberId) {
      console.log("[v0] Unauthorized - no session");
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    console.log("[v0] Member ID:", session.memberId);
    const supabase = createAdminClient();

    // Get member's organization
    const { data: member } = await supabase
      .from("members")
      .select("organization_id")
      .eq("id", session.memberId)
      .single();

    if (!member) {
      console.log("[v0] Member not found");
      return NextResponse.json({ error: "Member not found" }, { status: 404 });
    }

    console.log("[v0] Organization ID:", member.organization_id);

    // Fetch all active savings programs for the organization
    // Note: Using is_active field instead of status
    const { data: programs, error } = await supabase
      .from("savings_programs")
      .select(
        `
        *,
        member_program_enrollments!left (
          id,
          member_id,
          enrollment_status
        )
      `,
      )
      .eq("organization_id", member.organization_id)
      .eq("is_active", true)
      .eq(
        "member_program_enrollments.financial_mode",
        await programmeMode(session.organizationId),
      )
      .order("created_at", { ascending: false });

    if (error) {
      console.error("[v0] Error fetching programs:", error);
      throw error;
    }

    console.log("[v0] Found", programs?.length || 0, "active programs");

    if (programs && programs.length > 0) {
      console.log("[v0] Sample program:", {
        id: programs[0].id,
        name: programs[0].program_name,
        is_active: programs[0].is_active,
        enrollment_open: programs[0].enrollment_open,
      });
    }

    // Filter and enhance programs with enrollment status
    const enhancedPrograms = (
      await programmeMetrics(supabase, session.organizationId, programs || [])
    ).map((program: any) => {
      const memberEnrollment = program.member_program_enrollments?.find(
        (e: any) =>
          e.member_id === session.memberId && e.enrollment_status === "active",
      );

      const isEnrolled = !!memberEnrollment;
      const isFull =
        program.max_participants &&
        program.current_participants >= program.max_participants;
      // Can join if: not enrolled, not full, and enrollment is open
      const canJoin =
        !isEnrolled &&
        !isFull &&
        program.enrollment_open &&
        (!program.maturity_date || program.maturity_date >= savingsDay()) &&
        (!program.enrollment_start_date ||
          Date.parse(program.enrollment_start_date) <= Date.now()) &&
        (!program.enrollment_end_date ||
          Date.parse(program.enrollment_end_date) >= Date.now());

      const {
        member_program_enrollments: privateEnrollments,
        ...visibleProgram
      } = program;
      return {
        ...visibleProgram,
        isEnrolled,
        isFull,
        canJoin,
        spotsRemaining: program.max_participants
          ? program.max_participants - (program.current_participants || 0)
          : null,
      };
    });

    // Filter to only show programs where enrollment is open OR member is already enrolled
    const visiblePrograms =
      enhancedPrograms?.filter((p: any) => p.enrollment_open || p.isEnrolled) ||
      [];

    console.log("[v0] Total programs:", programs?.length || 0);
    console.log(
      "[v0] Visible programs (enrollment open or enrolled):",
      visiblePrograms.length,
    );

    if (visiblePrograms.length > 0) {
      console.log("[v0] First visible program:", {
        name: visiblePrograms[0].program_name,
        canJoin: visiblePrograms[0].canJoin,
        enrollmentOpen: visiblePrograms[0].enrollment_open,
        isEnrolled: visiblePrograms[0].isEnrolled,
      });
    }

    return NextResponse.json(visiblePrograms);
  } catch (error) {
    console.error("[v0] Error fetching available programs:", error);
    return NextResponse.json(
      {
        error: "Failed to fetch programs",
        details: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 },
    );
  }
}
