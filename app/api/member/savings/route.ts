import { createAdminClient } from "@/lib/supabase/server"
import { getMemberSession } from "@/lib/member-auth"
import { NextResponse } from "next/server"

// GET - Fetch member's savings plans
export async function GET() {
  try {
    const session = await getMemberSession()

    if (!session || !session.memberId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const supabase = createAdminClient()

    // Get member data
    const { data: member } = await supabase
      .from("members")
      .select("id, organization_id")
      .eq("id", session.memberId)
      .single()

    if (!member) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 })
    }

    // Fetch savings plans with transaction history
    const { data: savingsPlans, error } = await supabase
      .from("savings_plans")
      .select(`
        *,
        savings_transactions (
          id,
          transaction_type,
          amount,
          balance_before,
          balance_after,
          description,
          source,
          status,
          created_at
        )
      `)
      .eq("member_id", member.id)
      .order("created_at", { ascending: false })

    if (error) {
      console.error("Error fetching savings plans:", error)
      return NextResponse.json({ error: "Failed to fetch savings plans" }, { status: 500 })
    }

    // Calculate totals
    const totalSavings = savingsPlans?.reduce((sum, plan) => sum + Number(plan.current_amount || 0), 0) || 0
    const activePlans = savingsPlans?.filter((p) => p.status === "active").length || 0

    return NextResponse.json({
      savingsPlans: savingsPlans || [],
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

    // Get member data
    const { data: member, error: memberError } = await supabase
      .from("members")
      .select("id, organization_id, full_name")
      .eq("id", session.memberId)
      .single()

    if (memberError || !member) {
      console.error("Member not found:", memberError)
      return NextResponse.json({ error: "Member not found" }, { status: 404 })
    }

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
      member_id: member.id,
      organization_id: member.organization_id,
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
