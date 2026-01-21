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
    .select("id, organization_id, full_name")
    .eq("user_id", session.user.id)
    .single()

  if (!member) {
    return NextResponse.json({ error: "Member not found" }, { status: 404 })
  }

  const body = await request.json()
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

  // Validation
  if (!name || !targetAmount) {
    return NextResponse.json({ error: "Name and target amount are required" }, { status: 400 })
  }

  if (Number(targetAmount) <= 0) {
    return NextResponse.json({ error: "Target amount must be greater than 0" }, { status: 400 })
  }

  // Create savings plan
  const { data: savingsPlan, error } = await supabase
    .from("savings_plans")
    .insert({
      member_id: member.id,
      organization_id: member.organization_id,
      name,
      description: description || null,
      target_amount: Number(targetAmount),
      current_amount: 0,
      target_date: targetDate || null,
      auto_debit_enabled: autoDebitEnabled || false,
      auto_debit_amount: autoDebitAmount ? Number(autoDebitAmount) : null,
      auto_debit_frequency: autoDebitFrequency || null,
      lock_until_target: lockUntilTarget || false,
      status: "active",
    })
    .select()
    .single()

  if (error) {
    console.error("Error creating savings plan:", error)
    return NextResponse.json({ error: "Failed to create savings plan" }, { status: 500 })
  }

  return NextResponse.json({
    success: true,
    savingsPlan,
    message: `Savings plan "${name}" created successfully!`,
  })
}
