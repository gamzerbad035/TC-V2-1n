import { createClient } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

// GET - Fetch member's savings plans
export async function GET() {
  const supabase = await createClient()

  const {
    data: { session },
  } = await supabase.auth.getSession()

  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  // Get member data
  const { data: member } = await supabase
    .from("members")
    .select("id, organization_id")
    .eq("user_id", session.user.id)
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
}

// POST - Create a new savings plan
export async function POST(request: Request) {
  try {
    console.log("[v0] Creating new savings plan")
    const supabase = await createClient()

    const {
      data: { session },
    } = await supabase.auth.getSession()

    if (!session) {
      console.log("[v0] No session found for savings creation")
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Get member data
    const { data: member, error: memberError } = await supabase
      .from("members")
      .select("id, organization_id, full_name")
      .eq("user_id", session.user.id)
      .single()

    if (memberError || !member) {
      console.error("[v0] Member not found:", memberError)
      return NextResponse.json({ error: "Member not found" }, { status: 404 })
    }

    console.log("[v0] Member found:", member.id)

    const body = await request.json()
    console.log("[v0] Savings plan data:", { ...body, targetAmount: body.targetAmount ? "***" : null })

    const {
      name,
      description,
      targetAmount,
      targetDate,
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

    // Create savings plan
    const insertData = {
      member_id: member.id,
      organization_id: member.organization_id,
      name: name.trim(),
      description: description?.trim() || null,
      target_amount: targetAmountNum,
      current_amount: 0,
      target_date: targetDate || null,
      auto_debit_enabled: autoDebitEnabled || false,
      auto_debit_amount: autoDebitAmount ? Number(autoDebitAmount) : null,
      auto_debit_frequency: autoDebitFrequency || null,
      lock_until_target: lockUntilTarget || false,
      status: "active",
    }

    console.log("[v0] Inserting savings plan:", insertData)

    const { data: savingsPlan, error } = await supabase
      .from("savings_plans")
      .insert(insertData)
      .select()
      .single()

    if (error) {
      console.error("[v0] Error creating savings plan:", error)
      return NextResponse.json({ error: `Failed to create savings plan: ${error.message}` }, { status: 500 })
    }

    console.log("[v0] Savings plan created successfully:", savingsPlan.id)
    return NextResponse.json({
      success: true,
      savingsPlan,
      message: `Savings plan "${name}" created successfully!`,
    })
  } catch (error: any) {
    console.error("[v0] Unexpected error in savings creation:", error)
    return NextResponse.json({ error: error.message || "An unexpected error occurred" }, { status: 500 })
  }
}
