import { memberSavingsSnapshot } from "@/lib/member-savings-snapshot";
import { createMemberSavingsGoal } from "@/lib/create-member-savings-goal";
import { getMemberSession } from "@/lib/member-auth";
import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const session = await getMemberSession();
    if (!session)
      return NextResponse.json(
        { error: "Member login required" },
        { status: 401 },
      );
    const data = await memberSavingsSnapshot(
      session.organizationId,
      session.memberId,
      "",
      0,
      500,
    );
    return NextResponse.json({
      savingsPlans: data.plans,
      totalSavings: data.plans.reduce(
        (sum, p) => sum + Number(p.current_amount),
        0,
      ),
      activePlans: data.plans.filter((p) => p.status === "active").length,
    });
  } catch {
    return NextResponse.json(
      { error: "Savings records are temporarily unavailable. Please retry." },
      { status: 503 },
    );
  }
}
export const POST = createMemberSavingsGoal;
