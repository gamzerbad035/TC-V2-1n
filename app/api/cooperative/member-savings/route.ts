import { staffOwner } from "@/lib/staff-owner";
import { memberSavingsSnapshot } from "@/lib/member-savings-snapshot";
import { createAdminClient } from "@/lib/supabase/server";
import { recordAdminEvent } from "@/lib/console/server";
import { sendActivitySMS } from "@/lib/activity-sms";
import { NextResponse } from "next/server";
export async function GET(request: Request) {
  try {
    const actor = await staffOwner();
    if (!actor)
      return NextResponse.json(
        { error: "Cooperative owner required" },
        { status: 403 },
      );
    const params = new URL(request.url).searchParams,
      search = (params.get("q") || "").trim(),
      page = Number(params.get("page") || "0");
    if (search.length > 80 || !Number.isSafeInteger(page) || page < 0)
      return NextResponse.json(
        { error: "Invalid search or page" },
        { status: 400 },
      );
    return NextResponse.json(
      await memberSavingsSnapshot(
        actor.organizationId,
        undefined,
        search,
        page * 50,
        50,
      ),
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Savings activity could not be loaded. Please retry." },
      { status: 503 },
    );
  }
}
export async function POST(request: Request) {
  try {
    const actor = await staffOwner();
    if (!actor)
      return NextResponse.json(
        { error: "Cooperative owner required" },
        { status: 403 },
      );
    const b = await request.json(),
      uuid = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
    if (
      !uuid.test(b.memberId || "") ||
      !uuid.test(b.planId || "") ||
      !uuid.test(b.requestId || "") ||
      typeof b.amount !== "number" ||
      !Number.isFinite(b.amount) ||
      b.amount <= 0 ||
      Math.abs(b.amount * 100 - Math.round(b.amount * 100)) > 0.000001 ||
      typeof b.reason !== "string" ||
      b.reason.trim().length < 10 ||
      b.reason.length > 1000
    )
      return NextResponse.json(
        {
          error:
            "Select a member goal, amount, reference and recording reason.",
        },
        { status: 400 },
      );
    const { data, error } = await createAdminClient().rpc(
      "record_member_savings",
      {
        p_org: actor.organizationId,
        p_member: b.memberId,
        p_plan: b.planId,
        p_amount: b.amount,
        p_key: b.requestId,
        p_actor: actor.userId,
        p_reason: b.reason.trim(),
      },
    );
    if (error)
      return NextResponse.json(
        {
          error:
            error.code === "P0001"
              ? error.message
              : "Savings could not be recorded. No changes were saved.",
        },
        { status: 409 },
      );
    if (!data?.success) throw Error("Unconfirmed");
    if (!data.replayed)
      await recordAdminEvent(
        request,
        actor,
        "savings.member_contribution_recorded",
        "success",
        {
          member_id: b.memberId,
          plan_id: b.planId,
          amount: b.amount,
          request_id: b.requestId,
          reason: b.reason.trim(),
        },
      );
    await sendActivitySMS({
      org: actor.organizationId,
      member: b.memberId,
      event: "savings.deposit",
      reference: b.requestId,
      amount: b.amount,
    });
    return NextResponse.json({
      ...data,
      message: "Contribution recorded from the member wallet.",
    });
  } catch {
    return NextResponse.json(
      {
        error:
          "Savings recording is unavailable. Check the activity history before retrying.",
      },
      { status: 503 },
    );
  }
}
