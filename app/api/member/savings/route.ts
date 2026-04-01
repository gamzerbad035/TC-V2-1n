import { createAdminClient } from "@/lib/supabase/server"
import { getMemberSession } from "@/lib/member-auth"
import { NextResponse } from "next/server"

export const dynamic = "force-dynamic"

// GET - Fetch member's savings plans
export async function GET() {
  try {
    const session = await getMemberSession()

    if (!session || !session.memberId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const supabase = createAdminClient()

    // Fetch savings plans (no transaction join since table may not exist)
    const { data: savingsPlans, error } = await supabase
      .from("savings_plans")
      .select("*")
      .eq("member_id", session.memberId)
      .order("created_at", { ascending: false })

    if (error) {
      console.error("Error fetching savings plans:", error)
      return NextResponse.json({ error: "Failed to fetch savings plans" }, { status: 500 })
    }

    // Map plan_name to name for frontend compatibility
    const mappedPlans = (savingsPlans || []).map(plan => ({
      ...plan,
      name: plan.plan_name, // Add name alias for frontend
      target_date: plan.withdrawal_date, // Add target_date alias
    }))

    // Calculate totals
    const totalSavings = mappedPlans.reduce((sum, plan) => sum + Number(plan.current_amount || 0), 0)
    const activePlans = mappedPlans.filter((p) => p.status === "active").length

    return NextResponse.json({
      savingsPlans: mappedPlans,
      totalSavings,
      activePlans,
    })
  } catch (error) {
    console.error("Error in savings GET:", error)
    return NextResponse.json({ error: "Failed to fetch savings plans" }, { status: 500 })
  }
}

// POST - Create a new savings plan
export async function POST(request: Request) {
  try {
    const session = await getMemberSession()

    if (!session || !session.memberId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const supabase = createAdminClient()
    const body = await request.json()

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
    } = body

    // Enhanced validation
    if (!name || !name.trim()) {
      return NextResponse.json({ error: "Savings plan name is required" }, { status: 400 })
    }

    if (!targetAmount) {
      return NextResponse.json({ error: "Target amount is required" }, { status: 400 })
    }

    const targetAmountNum = Number(targetAmount)
    if (isNaN(targetAmountNum) || targetAmountNum <= 0) {
      return NextResponse.json({ error: "Target amount must be a positive number" }, { status: 400 })
    }

    // Validate auto-debit settings if enabled
    if (autoDebitEnabled) {
      const autoDebitAmountNum = Number(autoDebitAmount)
      if (isNaN(autoDebitAmountNum) || autoDebitAmountNum <= 0) {
        return NextResponse.json({ error: "Auto-debit amount must be a positive number" }, { status: 400 })
      }
      if (!autoDebitFrequency) {
        return NextResponse.json({ error: "Auto-debit frequency is required" }, { status: 400 })
      }
    }

    // Create savings plan — map targetDate/withdrawalDate to the DB column `withdrawal_date`
    const resolvedWithdrawalDate = withdrawalDate || targetDate || null

    const insertData = {
      member_id: session.memberId,
      organization_id: session.cooperativeId,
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
    }

    const { data: savingsPlan, error } = await supabase
      .from("savings_plans")
      .insert(insertData)
      .select()
      .single()

    if (error) {
      console.error("Error creating savings plan:", error)
      return NextResponse.json({ error: `Failed to create savings plan: ${error.message}` }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      savingsPlan,
      message: `Savings plan "${name}" created successfully!`,
    })
  } catch (error: any) {
    console.error("Unexpected error in savings creation:", error)
    return NextResponse.json({ error: error.message || "An unexpected error occurred" }, { status: 500 })
  }
}
