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

export async function POST(request: NextRequest) {
  try {
    const session = await getMemberSession();

    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const {
      plan_name,
      target_amount,
      withdrawal_date,
      auto_debit_enabled,
      auto_debit_amount,
      auto_debit_frequency,
    } = body;

    if (!plan_name || !target_amount || !withdrawal_date) {
      return NextResponse.json(
        {
          error:
            "Missing required fields: plan_name, target_amount, and withdrawal_date are required",
        },
        { status: 400 },
      );
    }

    if (
      !Number.isFinite(Number(target_amount)) ||
      Number(target_amount) <= 0 ||
      typeof plan_name !== "string" ||
      !plan_name.trim() ||
      !/^\d{4}-\d{2}-\d{2}$/.test(withdrawal_date)
    )
      return NextResponse.json(
        { error: "Enter a valid savings target, name and date" },
        { status: 400 },
      );
    if (auto_debit_enabled)
      return NextResponse.json(
        {
          error:
            "Scheduled savings deductions are not active. Turn off auto-debit and contribute manually.",
        },
        { status: 409 },
      );
    const supabase = createAdminClient();

    // Prepare insert data with proper type conversions
    const insertData = {
      member_id: session.memberId,
      organization_id: session.organizationId,
      plan_name: String(plan_name).trim(),
      target_amount: Number(target_amount),
      current_amount: 0,
      withdrawal_date: String(withdrawal_date),
      start_date: new Date().toISOString().split("T")[0], // Format: YYYY-MM-DD
      status: "active",
      auto_debit_enabled: Boolean(auto_debit_enabled),
      auto_debit_amount: auto_debit_enabled ? Number(auto_debit_amount) : null,
      auto_debit_frequency: auto_debit_enabled
        ? String(auto_debit_frequency)
        : null,
      contribution_frequency: "monthly",
      lock_until_target: false,
    };

    const { data: plan, error } = await supabase
      .from("savings_plans")
      .insert(insertData)
      .select()
      .single();

    if (error) {
      console.error("[v0] Create savings plan database error:", error);
      return NextResponse.json(
        {
          error: `Failed to create savings plan: ${error.message}`,
        },
        { status: 500 },
      );
    }

    return NextResponse.json({ success: true, plan });
  } catch (error) {
    console.error("[v0] Create savings plan error:", error);
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Internal server error",
      },
      { status: 500 },
    );
  }
}
