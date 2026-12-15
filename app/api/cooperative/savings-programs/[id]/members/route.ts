import { programmeMode } from "@/lib/programme-mode";
import { recordAdminEvent } from "@/lib/console/server";
import { createCooperativeClient } from "@/lib/cooperative-client";
import { sendActivitySMS } from "@/lib/activity-sms";
import { NextResponse } from "next/server";

// GET - Fetch all members enrolled in a program
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id: programId } = await params;
    const supabase = await createCooperativeClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Get program and verify admin access
    const { data: program } = await supabase
      .from("savings_programs")
      .select("organization_id, program_name")
      .eq("id", programId)
      .single();

    if (!program) {
      return NextResponse.json({ error: "Program not found" }, { status: 404 });
    }

    // Verify admin
    const { data: admin } = await supabase
      .from("organization_admins")
      .select("*")
      .eq("organization_id", program.organization_id)
      .eq("user_id", user.id)
      .eq("status", "active")
      .single();

    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    // Fetch enrolled members — use member_id column (not member_number)
    const { data: members, error } = await supabase
      .from("member_program_enrollments")
      .select(
        `
        id,
        enrollment_date,
        enrollment_status,
        enrolled_amount,
        target_amount,
        total_contributed,
        last_contribution_date,
        contribution_count,
        enrollment_notes,
        members:member_id (
          id,
          member_id,
          full_name,
          email,
          phone,
          status
        )
      `,
      )
      .eq("program_id", programId)
      .order("enrollment_date", { ascending: false })
      .eq("financial_mode", await programmeMode(supabase.actor.organizationId));

    if (error) throw error;

    // Calculate statistics
    const totalMembers = members?.length || 0;
    const activeMembers =
      members?.filter((m) => m.enrollment_status === "active").length || 0;
    const totalContributed =
      members?.reduce((sum, m) => sum + Number(m.total_contributed || 0), 0) ||
      0;
    const avgContribution =
      totalMembers > 0 ? totalContributed / totalMembers : 0;

    return NextResponse.json({
      program: {
        id: programId,
        name: program.program_name,
      },
      members: members || [],
      statistics: {
        totalMembers,
        activeMembers,
        inactiveMembers: totalMembers - activeMembers,
        totalContributed,
        avgContribution,
      },
    });
  } catch (error) {
    console.error("Error fetching program members:", error);
    return NextResponse.json(
      { error: "Failed to fetch program members" },
      { status: 500 },
    );
  }
}

// POST - Manually add a member to a program (admin function)
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id: programId } = await params;
    const supabase = await createCooperativeClient();
    const body = await request.json();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Get program and verify admin access
    const { data: program } = await supabase
      .from("savings_programs")
      .select("organization_id, max_participants, current_participants")
      .eq("id", programId)
      .single();

    if (!program) {
      return NextResponse.json({ error: "Program not found" }, { status: 404 });
    }

    // Verify admin
    const { data: admin } = await supabase
      .from("organization_admins")
      .select("*")
      .eq("organization_id", program.organization_id)
      .eq("user_id", user.id)
      .eq("status", "active")
      .single();

    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    // Validate member exists
    const { data: member } = await supabase
      .from("members")
      .select("id")
      .eq("id", body.member_id)
      .eq("organization_id", program.organization_id)
      .single();

    if (!member) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 });
    }

    // Check if member is already enrolled
    const { data: existing } = await supabase
      .from("member_program_enrollments")
      .select("id")
      .eq("program_id", programId)
      .eq("member_id", body.member_id)
      .eq("financial_mode", await programmeMode(supabase.actor.organizationId))
      .single();

    if (existing) {
      return NextResponse.json(
        { error: "Member is already enrolled in this program" },
        { status: 400 },
      );
    }

    if (Number(body.enrolled_amount || 0) !== 0)
      return NextResponse.json(
        {
          error:
            "Enrol with a zero balance, then approve a funded contribution request.",
        },
        { status: 400 },
      );
    const { data: result, error } = await supabase.rpc(
      "enroll_cooperative_program",
      {
        p_member: body.member_id,
        p_org: program.organization_id,
        p_program: programId,
        p_amount: 0,
        p_target: body.target_amount || null,
      },
    );
    const enrollment = result?.enrollment;
    if (error) throw error;

    await recordAdminEvent(
      request,
      supabase.actor,
      "programme.enrolled",
      "success",
    );
    if (enrollment?.id && !result.replayed)
      await sendActivitySMS({
        org: program.organization_id,
        member: body.member_id,
        event: "savings.enrolled",
        reference: enrollment.id,
        mode: enrollment.financial_mode,
      });
    return NextResponse.json(enrollment);
  } catch (error) {
    console.error("Error adding member to program:", error);
    return NextResponse.json(
      { error: "Failed to add member to program" },
      { status: 500 },
    );
  }
}
