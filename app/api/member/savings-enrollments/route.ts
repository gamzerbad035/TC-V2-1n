import { confirmMemberActionPassword } from "@/lib/member-action-password";
import { programmeMode } from "@/lib/programme-mode";
import { sendActivitySMS } from "@/lib/activity-sms";
import { createAdminClient } from "@/lib/supabase/server";
import { getMemberSession } from "@/lib/member-auth";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  try {
    const session = await getMemberSession();

    if (!session || !session.memberId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const memberId = searchParams.get("member_id");

    if (!memberId) {
      return NextResponse.json(
        { error: "Member ID is required" },
        { status: 400 },
      );
    }

    // Verify member belongs to session
    if (memberId !== session.memberId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    const supabase = createAdminClient();

    // Fetch member's enrollments with program details
    const { data: enrollments, error } = await supabase
      .from("member_program_enrollments")
      .select(
        `
        *,
        savings_programs (*)
      `,
      )
      .eq("member_id", memberId)
      .eq("organization_id", session.organizationId)
      .eq("enrollment_status", "active")
      .order("created_at", { ascending: false })
      .eq("financial_mode", await programmeMode(session.organizationId));

    if (error) {
      console.error("Error fetching enrollments:", error);
      throw error;
    }

    return NextResponse.json(enrollments || []);
  } catch (error) {
    console.error("Error fetching enrollments:", error);
    return NextResponse.json(
      { error: "Failed to fetch enrollments" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const session = await getMemberSession();
  if (!session)
    return NextResponse.json(
      { error: "Member login required" },
      { status: 401 },
    );
  try {
    const body = await request.json();
    const amount = Number(body.enrolled_amount);
    if (
      typeof body.program_id !== "string" ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      (body.organization_id &&
        body.organization_id !== session.organizationId) ||
      (body.member_id && body.member_id !== session.memberId)
    )
      return NextResponse.json(
        { error: "Valid programme, member and contribution required" },
        { status: 400 },
      );
    const target = body.target_amount ? Number(body.target_amount) : null;
    if (target !== null && (!Number.isFinite(target) || target < amount))
      return NextResponse.json(
        { error: "Target must be at least your initial contribution" },
        { status: 400 },
      );
    const denied = await confirmMemberActionPassword(session, body.password);
    if (denied) return denied;
    const { data, error } = await createAdminClient().rpc(
      "enroll_cooperative_program",
      {
        p_member: session.memberId,
        p_org: session.organizationId,
        p_program: body.program_id,
        p_amount: amount,
        p_target: target,
      },
    );
    if (!error && data?.success)
      await sendActivitySMS({
        org: session.organizationId,
        member: session.memberId,
        event: "savings.enrolled",
        reference: data.enrollment?.id || body.program_id,
        amount,
      });
    return error
      ? NextResponse.json(
          {
            error:
              error.code === "P0001"
                ? error.message
                : "Enrolment could not be saved; no changes were made",
          },
          { status: 409 },
        )
      : NextResponse.json(data);
  } catch {
    return NextResponse.json(
      { error: "Enrolment unavailable" },
      { status: 503 },
    );
  }
}
