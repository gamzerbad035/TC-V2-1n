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

    // Fetch all withdrawal requests including history (no status filter)
    const { data: requests, error } = await supabase
      .from("withdrawal_requests")
      .select(`
        id,
        member_id,
        savings_plan_id,
        amount,
        reason,
        status,
        bank_account_number,
        bank_account_name,
        bank_code,
        rejection_reason,
        processed_by,
        processed_at,
        created_at,
        updated_at,
        savings_plans (
          id,
          plan_name,
          current_amount,
          target_amount
        )
      `)
      .eq("member_id", session.memberId)
      .order("created_at", { ascending: false })

    if (error) {
      console.error("[v0] Withdrawal requests fetch error:", error)
      return NextResponse.json({ error: "Failed to fetch requests" }, { status: 500 })
    }

    return NextResponse.json({ requests: requests || [] })
  } catch (error) {
    console.error("[v0] Withdrawal requests API error:", error)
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
    const { savings_plan_id, amount, reason } = body

    if (!savings_plan_id || !amount || !reason) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 })
    }

    const supabase = createAdminClient()

    // Verify savings plan exists and belongs to member
    const { data: plan, error: planError } = await supabase
      .from("savings_plans")
      .select("*")
      .eq("id", savings_plan_id)
      .eq("member_id", session.memberId)
      .single()

    if (planError || !plan) {
      return NextResponse.json({ error: "Savings plan not found" }, { status: 404 })
    }

    if (plan.current_amount < Number(amount)) {
      return NextResponse.json({ error: "Insufficient savings balance" }, { status: 400 })
    }

    // Create withdrawal request
    const { data: requestData, error: requestError } = await supabase
      .from("withdrawal_requests")
      .insert({
        member_id: session.memberId,
        organization_id: session.organizationId,
        savings_plan_id,
        amount: Number(amount),
        reason,
        status: "pending",
      })
      .select()
      .single()

    if (requestError) {
      console.error("[v0] Create request error:", requestError)
      return NextResponse.json({ error: "Failed to create request" }, { status: 500 })
    }

    return NextResponse.json({ success: true, request: requestData })
  } catch (error) {
    console.error("[v0] Create withdrawal request error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
