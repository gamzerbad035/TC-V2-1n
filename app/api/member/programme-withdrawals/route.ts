import { sendActivitySMS } from "@/lib/activity-sms";
import { confirmMemberActionPassword } from "@/lib/member-action-password";
import { NextResponse } from "next/server";
import { getMemberSession } from "@/lib/member-auth";
import { createAdminClient } from "@/lib/supabase/server";
export async function POST(request: Request) {
  try {
    const s = await getMemberSession();
    if (!s)
      return NextResponse.json(
        { error: "Member login required" },
        { status: 401 },
      );
    const b = await request.json();
    if (
      !/^[a-f0-9-]{36}$/i.test(b.enrollmentId || "") ||
      !/^[a-f0-9-]{36}$/i.test(b.requestId || "") ||
      typeof b.amount !== "number" ||
      !Number.isFinite(b.amount) ||
      b.amount <= 0 ||
      typeof b.reason !== "string" ||
      b.reason.trim().length < 3 ||
      b.reason.length > 500
    )
      return NextResponse.json(
        { error: "Valid enrolment, amount and reason required" },
        { status: 400 },
      );
    const denied = await confirmMemberActionPassword(s, b.password);
    if (denied) return denied;
    const { data, error } = await createAdminClient().rpc(
      "request_programme_release",
      {
        p_org: s.organizationId,
        p_member: s.memberId,
        p_enrollment: b.enrollmentId,
        p_amount: b.amount,
        p_reason: b.reason.trim(),
        p_key: b.requestId,
      },
    );
    if (!error && data?.request?.id && !data.replayed)
      await sendActivitySMS({
        org: s.organizationId,
        member: s.memberId,
        event: "savings.release_requested",
        reference: data.request.id,
        amount: Number(data.request.amount),
        mode: data.request.financial_mode,
      });
    return error
      ? NextResponse.json(
          {
            error:
              error.code === "P0001"
                ? error.message
                : "Request could not be saved",
          },
          { status: 409 },
        )
      : NextResponse.json(data);
  } catch {
    return NextResponse.json(
      { error: "Withdrawal request unavailable" },
      { status: 503 },
    );
  }
}
