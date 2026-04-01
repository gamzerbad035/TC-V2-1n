import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { getMemberSession } from "@/lib/member-auth"

export const dynamic = "force-dynamic"

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ planId: string }> }
) {
  try {
    const { planId } = await params
    const session = await getMemberSession()
    
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await request.json()
    const { amount } = body

    if (!amount || Number(amount) <= 0) {
      return NextResponse.json({ error: "Invalid amount" }, { status: 400 })
    }

    const supabase = createAdminClient()

    // Get savings plan
    const { data: plan, error: planError } = await supabase
      .from("savings_plans")
      .select("*")
      .eq("id", planId)
      .eq("member_id", session.memberId)
      .single()

    if (planError || !plan) {
      return NextResponse.json({ error: "Savings plan not found" }, { status: 404 })
    }

    // Get member wallet - correct table name is member_wallets
    const { data: wallet, error: walletError } = await supabase
      .from("member_wallets")
      .select("*")
      .eq("member_id", session.memberId)
      .single()

    if (walletError || !wallet) {
      return NextResponse.json({ error: "Wallet not found" }, { status: 404 })
    }

    if (wallet.balance < Number(amount)) {
      return NextResponse.json({ error: "Insufficient wallet balance" }, { status: 400 })
    }

    // Update wallet
    const newBalance = wallet.balance - Number(amount)
    await supabase
      .from("member_wallets")
      .update({ 
        balance: newBalance,
        total_withdrawals: (wallet.total_withdrawals || 0) + Number(amount),
        updated_at: new Date().toISOString()
      })
      .eq("id", wallet.id)

    // Update savings plan
    const newSavingsAmount = plan.current_amount + Number(amount)
    await supabase
      .from("savings_plans")
      .update({ 
        current_amount: newSavingsAmount,
        updated_at: new Date().toISOString()
      })
      .eq("id", planId)

    // Record transaction - use organizationId (UUID), not cooperativeId (string ID)
    await supabase.from("transactions").insert({
      organization_id: session.organizationId,
      member_id: session.memberId,
      wallet_id: wallet.id,
      transaction_type: "savings_deposit",
      amount: Number(amount),
      balance_before: wallet.balance,
      balance_after: newBalance,
      description: `Deposit to ${plan.plan_name}`,
      status: "completed",
      metadata: { savings_plan_id: planId },
    })

    return NextResponse.json({ 
      success: true,
      message: "Deposit successful",
      new_savings_balance: newSavingsAmount,
      new_wallet_balance: newBalance
    })
  } catch (error) {
    console.error("[v0] Savings deposit error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
