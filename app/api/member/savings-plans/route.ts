import { createMemberSavingsGoal } from "@/lib/create-member-savings-goal";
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

    const { data: plans, error } = await supabase
      .from("savings_plans")
      .select("*")
      .eq("member_id", session.memberId)
      .eq("organization_id", session.organizationId)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("[v0] Savings plans fetch error:", error);
      return NextResponse.json(
        { error: "Failed to fetch savings plans" },
        { status: 500 },
      );
    }

    return NextResponse.json({ plans: plans || [] });
  } catch (error) {
    console.error("[v0] Savings plans API error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}

export const POST = createMemberSavingsGoal;
