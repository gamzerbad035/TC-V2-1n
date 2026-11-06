import { programmeMode } from "@/lib/programme-mode";
import { NextResponse } from "next/server";
import { getMemberSession } from "@/lib/member-auth";
import { createAdminClient } from "@/lib/supabase/server";
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getMemberSession();
  if (!session)
    return NextResponse.json(
      { error: "Member login required" },
      { status: 401 },
    );
  const { id } = await params;
  const { action } = await request.json();
  if (!["pause", "resume", "cancel"].includes(action))
    return NextResponse.json(
      { error: "Invalid enrolment action" },
      { status: 400 },
    );
  const db = createAdminClient();
  const mode = await programmeMode(session.organizationId);
  let table = "member_program_enrollments";
  let result = await db
    .from(table)
    .select("*")
    .eq("id", id)
    .eq("member_id", session.memberId)
    .eq("organization_id", session.organizationId)
    .eq("financial_mode", mode)
    .maybeSingle();
  if (result.error)
    return NextResponse.json(
      { error: "Enrolment unavailable" },
      { status: 503 },
    );
  if (!result.data && mode === "live") {
    table = "savings_program_enrollments";
    result = await db
      .from(table)
      .select("*")
      .eq("id", id)
      .eq("member_id", session.memberId)
      .eq("organization_id", session.organizationId)
      .maybeSingle();
  }
  const e = result.data;
  if (!e)
    return NextResponse.json({ error: "Enrolment not found" }, { status: 404 });
  if (
    action === "cancel" &&
    Number(e.enrolled_amount || e.total_contributed || 0) > 0
  )
    return NextResponse.json(
      {
        error:
          "Request release of your programme savings before cancelling this enrolment.",
      },
      { status: 409 },
    );
  const status =
    action === "pause"
      ? "paused"
      : action === "resume"
        ? "active"
        : "cancelled";
  const { data, error } = await db
    .from(table)
    .update(
      table === "member_program_enrollments"
        ? { enrollment_status: status }
        : { status },
    )
    .eq("id", id)
    .eq("member_id", session.memberId)
    .eq("organization_id", session.organizationId)
    .select()
    .single();
  return error
    ? NextResponse.json(
        { error: "Enrolment could not be updated" },
        { status: 503 },
      )
    : NextResponse.json({ success: true, enrollment: { ...data, status } });
}
export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return PATCH(
    new Request(request.url, {
      method: "PATCH",
      headers: request.headers,
      body: JSON.stringify({ action: "cancel" }),
    }),
    context,
  );
}
