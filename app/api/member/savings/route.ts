import { createAdminClient } from "@/lib/supabase/server";
import { getMemberSession } from "@/lib/member-auth";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// GET - Fetch member's savings plans
export async function GET() {
  try {
    const session = await getMemberSession();

    if (!session || !session.memberId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabase = createAdminClient();

    // Fetch savings plans
    const { data: savingsPlans, error } = await supabase
      .from("savings_plans")
      .select("*")
      .eq("member_id", session.memberId)
      .eq("organization_id", session.organizationId)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Error fetching savings plans:", error);
      return NextResponse.json(
        { error: "Failed to fetch savings plans" },
        { status: 500 },
      );
    }

    // Fetch transactions for each savings plan from the transactions table
    const planIds = (savingsPlans || []).map((p) => p.id);
    let planTransactions: Record<string, any[]> = {};

    if (planIds.length > 0) {
      const { data: transactions } = await supabase
        .from("transactions")
        .select("*")
        .eq("member_id", session.memberId)
        .eq("organization_id", session.organizationId)
        .in("transaction_type", [
          "transfer",
          "savings_deposit",
          "savings_withdrawal",
        ])
        .order("created_at", { ascending: false })
        .limit(100);

      // Group transactions by savings_plan_id from metadata
      if (transactions) {
        for (const tx of transactions) {
          const planId = tx.metadata?.savings_plan_id;
          if (planId) {
            if (!planTransactions[planId]) {
              planTransactions[planId] = [];
            }
            planTransactions[planId].push({
              id: tx.id,
              transaction_type:
                tx.transaction_type === "savings_deposit" ||
                tx.metadata?.savings_action === "savings_deposit"
                  ? "deposit"
                  : "withdrawal",
              amount: tx.amount,
              balance_before: tx.balance_before,
              balance_after: tx.balance_after,
              description: tx.description,
              status: tx.status,
              created_at: tx.created_at,
            });
          }
        }
      }
    }

    // Map plan_name to name for frontend compatibility
    const mappedPlans = (savingsPlans || []).map((plan) => ({
      ...plan,
      name: plan.plan_name, // Add name alias for frontend
      target_date: plan.withdrawal_date, // Add target_date alias
      savings_transactions: planTransactions[plan.id] || [],
    }));

    // Calculate totals
    const totalSavings = mappedPlans.reduce(
      (sum, plan) => sum + Number(plan.current_amount || 0),
      0,
    );
    const activePlans = mappedPlans.filter((p) => p.status === "active").length;

    return NextResponse.json({
      savingsPlans: mappedPlans,
      totalSavings,
      activePlans,
    });
  } catch (error) {
    console.error("Error in savings GET:", error);
    return NextResponse.json(
      { error: "Failed to fetch savings plans" },
      { status: 500 },
    );
  }
}

// POST - Create a new savings plan
export async function POST(request: Request) {
  try {
    const session = await getMemberSession();

    if (!session || !session.memberId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabase = createAdminClient();
    const body = await request.json();

    const {
      name,
      description,
      targetAmount,
      targetDate,
      withdrawalDate,
      autoDebitEnabled,
      autoDebitAmount,
      autoDebitFrequency,
      lockUntilTarget,
    } = body;

    // Enhanced validation
    if (!name || !name.trim()) {
      return NextResponse.json(
        { error: "Savings plan name is required" },
        { status: 400 },
      );
    }

    if (!targetAmount) {
      return NextResponse.json(
        { error: "Target amount is required" },
        { status: 400 },
      );
    }

    const targetAmountNum = Number(targetAmount);
    if (!Number.isFinite(targetAmountNum) || targetAmountNum <= 0) {
      return NextResponse.json(
        { error: "Target amount must be a positive number" },
        { status: 400 },
      );
    }

    if (autoDebitEnabled)
      return NextResponse.json(
        {
          error:
            "Scheduled savings deductions are not active. Turn off auto-debit and contribute manually from your wallet.",
        },
        { status: 409 },
      );
    // Validate auto-debit settings if enabled
    if (autoDebitEnabled) {
      const autoDebitAmountNum = Number(autoDebitAmount);
      if (!Number.isFinite(autoDebitAmountNum) || autoDebitAmountNum <= 0) {
        return NextResponse.json(
          { error: "Auto-debit amount must be a positive number" },
          { status: 400 },
        );
      }
      if (!autoDebitFrequency) {
        return NextResponse.json(
          { error: "Auto-debit frequency is required" },
          { status: 400 },
        );
      }
    }

    // Create savings plan — map targetDate/withdrawalDate to the DB column `withdrawal_date`
    const resolvedWithdrawalDate = withdrawalDate || targetDate || null;

    if (
      resolvedWithdrawalDate &&
      !/^\d{4}-\d{2}-\d{2}$/.test(resolvedWithdrawalDate)
    )
      return NextResponse.json(
        { error: "Enter a valid withdrawal date" },
        { status: 400 },
      );
    const insertData = {
      member_id: session.memberId,
      organization_id: session.organizationId,
      plan_name: name.trim(),
      description: description?.trim() || null,
      target_amount: targetAmountNum,
      current_amount: 0,
      start_date: new Date().toISOString().split("T")[0],
      withdrawal_date: resolvedWithdrawalDate || null,
      auto_debit_enabled: autoDebitEnabled || false,
      auto_debit_amount: autoDebitAmount ? Number(autoDebitAmount) : null,
      auto_debit_frequency: autoDebitFrequency || null,
      lock_until_target: lockUntilTarget || false,
      status: "active",
    };

    const { data: savingsPlan, error } = await supabase
      .from("savings_plans")
      .insert(insertData)
      .select()
      .single();

    if (error) {
      console.error("Error creating savings plan:", error);
      return NextResponse.json(
        { error: `Failed to create savings plan: ${error.message}` },
        { status: 500 },
      );
    }

    return NextResponse.json({
      success: true,
      savingsPlan,
      message: `Savings plan "${name}" created successfully!`,
    });
  } catch (error: any) {
    console.error("Unexpected error in savings creation:", error);
    return NextResponse.json(
      { error: error.message || "An unexpected error occurred" },
      { status: 500 },
    );
  }
}
