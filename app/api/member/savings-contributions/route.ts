import { confirmMemberActionPassword } from "@/lib/member-action-password";
import { sendActivitySMS } from "@/lib/activity-sms";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { getMemberSession } from "@/lib/member-auth";
export async function POST(request: Request) {
  const session = await getMemberSession();
  if (!session)
    return NextResponse.json(
      { error: "Member login required" },
      { status: 401 },
    );
  try {
    const body = await request.json();
    const amount = Number(body?.amount);
    const key = request.headers.get("idempotency-key") || body?.request_id;
    if (
      (body.member_id && body.member_id !== session.memberId) ||
      (body.organization_id && body.organization_id !== session.organizationId)
    )
      return NextResponse.json(
        { error: "Membership mismatch" },
        { status: 403 },
      );
    if (
      !Number.isFinite(amount) ||
      amount <= 0 ||
      typeof key !== "string" ||
      !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(key) ||
      !body.program_id ||
      !body.enrollment_id ||
      (body.payment_method && body.payment_method !== "wallet")
    )
      return NextResponse.json(
        { error: "Valid wallet contribution and request reference required" },
        { status: 400 },
      );
    const denied = await confirmMemberActionPassword(session, body.password);
    if (denied) return denied;
    const { data, error } = await createAdminClient().rpc(
      "contribute_member_program",
      {
        p_member: session.memberId,
        p_org: session.organizationId,
        p_program: body.program_id,
        p_enrollment: body.enrollment_id,
        p_amount: amount,
        p_key: key,
      },
    );
    if (!error && data?.success)
      await sendActivitySMS({
        org: session.organizationId,
        member: session.memberId,
        event: "savings.contributed",
        reference: key,
        amount,
      });
    return error
      ? NextResponse.json(
          {
            error:
              error.code === "P0001"
                ? error.message
                : "Contribution unavailable; no changes were made",
          },
          { status: 409 },
        )
      : NextResponse.json(data);
  } catch {
    return NextResponse.json(
      { error: "Contribution could not be submitted" },
      { status: 503 },
    );
  }
}
