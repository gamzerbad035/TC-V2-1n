import { confirmMemberActionPassword } from "@/lib/member-action-password";
import { sendActivitySMS } from "@/lib/activity-sms";
import { NextResponse } from "next/server";
import { getMemberSession } from "@/lib/member-auth";
import { createAdminClient } from "@/lib/supabase/server";
export async function memberSavingsAction(
  request: Request,
  plan: string,
  action: "deposit" | "withdraw",
) {
  const session = await getMemberSession();
  if (!session)
    return NextResponse.json(
      { error: "Member login required" },
      { status: 401 },
    );
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request body" },
      { status: 400 },
    );
  }
  const amount = Number(body?.amount);
  const key = request.headers.get("idempotency-key") || body?.request_id;
  if (
    !Number.isFinite(amount) ||
    amount <= 0 ||
    Math.abs(Math.round(amount * 100) - amount * 100) > 0.000001 ||
    typeof key !== "string" ||
    !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(key)
  )
    return NextResponse.json(
      {
        error:
          "Valid amount and request reference required. Refresh and retry.",
      },
      { status: 400 },
    );
  const denied = await confirmMemberActionPassword(session, body.password);
  if (denied) return denied;
  const { data, error } = await createAdminClient().rpc("move_member_savings", {
    p_member: session.memberId,
    p_org: session.organizationId,
    p_plan: plan,
    p_amount: amount,
    p_action: action,
    p_key: key,
  });
  if (!error && data?.success)
    await sendActivitySMS({
      org: session.organizationId,
      member: session.memberId,
      event: action === "deposit" ? "savings.deposit" : "savings.withdraw",
      reference: key,
      amount,
    });
  return error
    ? NextResponse.json(
        {
          error:
            error.code === "P0001"
              ? error.message
              : "Savings movement unavailable; no changes were made",
        },
        { status: 409 },
      )
    : NextResponse.json(data);
}
