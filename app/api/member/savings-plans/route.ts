import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { getMemberSession } from "@/lib/member-auth"

export const dynamic = "force-dynamic"

export async function GET() {
  try {
    const session = await getMemberSession()
    
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const supabase = createAdminClient()

    const { data: plans, error } = await supabase
      .from("savings_plans")
      .select("*")
      .eq("member_id", session.memberId)
      .order("created_at", { ascending: false })

    if (error) {
      console.error("[v0] Savings plans fetch error:", error)
      return NextResponse.json({ error: "Failed to fetch savings plans" }, { status: 500 })
    }

    return NextResponse.json({ plans: plans || [] })
  } catch (error) {
    console.error("[v0] Savings plans API error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getMemberSession()
    
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await request.json()
    const { plan_name, target_amount, withdrawal_date, auto_debit_enabled, auto_debit_amount, auto_debit_frequency } = body

    if (!plan_name || !target_amount || !withdrawal_date) {
      return NextResponse.json({ error: "Missing required fields: plan_name, target_amount, and withdrawal_date are required" }, { status: 400 })
    }

    const supabase = createAdminClient()

    // Prepare insert data with proper type conversions
    const insertData = {
      member_id: session.memberId,
      organization_id: session.cooperativeId,
      plan_name: String(plan_name).trim(),
      target_amount: Number(target_amount),
      current_amount: 0,
      withdrawal_date: String(withdrawal_date),
      start_date: new Date().toISOString().split('T')[0], // Format: YYYY-MM-DD
      status: "active",
      auto_debit_enabled: Boolean(auto_debit_enabled),
      auto_debit_amount: auto_debit_enabled ? Number(auto_debit_amount) : null,
      auto_debit_frequency: auto_debit_enabled ? String(auto_debit_frequency) : null,
      contribution_frequency: "monthly",
      lock_until_target: false,
    }

    console.log("[v0] Creating savings plan with data:", insertData)

    const { data: plan, error } = await supabase
      .from("savings_plans")
      .insert(insertData)
      .select()
      .single()

    if (error) {
      console.error("[v0] Create savings plan database error:", error)
      return NextResponse.json({ 
        error: error.message || "Failed to create savings plan",
        details: process.env.NODE_ENV === "development" ? error : undefined
      }, { status: 500 })
    }

    console.log("[v0] Savings plan created successfully:", plan.id)
    return NextResponse.json({ success: true, plan })
  } catch (error) {
    console.error("[v0] Create savings plan error:", error)
    return NextResponse.json({ error: error instanceof Error ? error.message : "Internal server error" }, { status: 500 })
  }
}
