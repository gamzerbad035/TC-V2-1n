import { sendActivitySMS } from "@/lib/activity-sms";
import { confirmMemberActionPassword } from "@/lib/member-action-password";
import { walletMode } from "@/lib/cooperative-wallet";
import { savingsRequestBalances } from "@/lib/member-savings-snapshot";
import { type NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { getMemberSession } from "@/lib/member-auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await getMemberSession();

    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabase = createAdminClient();

    // Fetch all withdrawal requests including history (no status filter)
    const { data: requests, error } = await supabase
      .from("withdrawal_requests")
      .select(
        `
        id,
        member_id,
        savings_plan_id,
        amount,
        reason,
        status,
        bank_account_number,
        bank_account_name,
        bank_code,
        rejection_reason,
        processed_by,
        processed_at,
        created_at,
        updated_at,
        savings_plans (
          id,
          plan_name,
          current_amount,
          target_amount
        )
      `,
      )
      .eq("member_id", session.memberId)
      .eq("organization_id", session.organizationId)
      .eq("financial_mode", await walletMode(session.organizationId))
      .order("created_at", { ascending: false });

    if (error) {
      console.error("[v0] Withdrawal requests fetch error:", error);
      return NextResponse.json(
        { error: "Failed to fetch requests" },
        { status: 500 },
      );
    }

    return NextResponse.json({
      requests: await savingsRequestBalances(
        session.organizationId,
        requests || [],
      ),
    });
  } catch (error) {
    console.error("[v0] Withdrawal requests API error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  const session = await getMemberSession();
  if (!session)
    return NextResponse.json(
      { error: "Member login required" },
      { status: 401 },
    );
  try {
    const body = await request.json();
    const amount = Number(body?.amount);
    if (
      !body?.savings_plan_id ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      typeof body.reason !== "string"
    )
      return NextResponse.json(
        { error: "Valid savings plan, amount and reason required" },
        { status: 400 },
      );
    const denied = await confirmMemberActionPassword(session, body.password);
    if (denied) return denied;
    const { data, error } = await createAdminClient().rpc(
      "request_member_savings_release",
      {
        p_member: session.memberId,
        p_org: session.organizationId,
        p_plan: body.savings_plan_id,
        p_amount: amount,
        p_reason: body.reason,
      },
    );
    if (!error && data?.request?.id && !data.replayed)
      await sendActivitySMS({
        org: session.organizationId,
        member: session.memberId,
        event: "savings.goal_release",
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
                : "Savings request unavailable",
          },
          { status: 409 },
        )
      : NextResponse.json(data);
  } catch {
    return NextResponse.json(
      { error: "Invalid request body" },
      { status: 400 },
    );
  }
}
