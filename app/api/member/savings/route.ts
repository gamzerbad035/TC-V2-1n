import { createMemberSavingsGoal } from "@/lib/create-member-savings-goal";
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
      const { data: transactions, error: historyError } = await supabase
        .from("transactions")
        .select("*")
        .eq("member_id", session.memberId)
        .eq("organization_id", session.organizationId)
        .in("metadata->>savings_plan_id", planIds)
        .in("transaction_type", [
          "transfer",
          "savings_deposit",
          "savings_withdrawal",
        ])
        .order("created_at", { ascending: false })
        .limit(100);

      if (historyError) return NextResponse.json({ error: "Savings history could not be loaded. Please retry." }, { status: 503 });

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

export const POST = createMemberSavingsGoal;
