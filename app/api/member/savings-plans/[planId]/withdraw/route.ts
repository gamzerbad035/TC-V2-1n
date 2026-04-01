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

    // Check withdrawal date
    const withdrawalDate = new Date(plan.withdrawal_date)
    const now = new Date()

    if (now < withdrawalDate) {
      return NextResponse.json({ 
        error: "Withdrawal not allowed yet",
        message: `You can only withdraw after ${withdrawalDate.toLocaleDateString()}`
      }, { status: 400 })
    }

    if (plan.current_amount < Number(amount)) {
      return NextResponse.json({ error: "Insufficient savings balance" }, { status: 400 })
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

    // Update savings plan
    const newSavingsAmount = plan.current_amount - Number(amount)
    await supabase
      .from("savings_plans")
      .update({ 
        current_amount: newSavingsAmount,
        status: newSavingsAmount === 0 ? "completed" : "active",
        updated_at: new Date().toISOString()
      })
      .eq("id", planId)

    // Credit back to wallet
    const newBalance = Number(wallet.balance) + Number(amount)
    await supabase
      .from("member_wallets")
      .update({ 
        balance: newBalance,
        total_deposits: (Number(wallet.total_deposits) || 0) + Number(amount),
        last_deposit_date: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .eq("id", wallet.id)

    // Record transaction - use organizationId (UUID), not cooperativeId (string ID)
    await supabase.from("transactions").insert({
      organization_id: session.organizationId,
      member_id: session.memberId,
      wallet_id: wallet.id,
      transaction_type: "savings_withdrawal",
      amount: Number(amount),
      balance_before: wallet.balance,
      balance_after: newBalance,
      description: `Withdrawal from ${plan.plan_name}`,
      status: "completed",
      metadata: { savings_plan_id: planId },
    })

    return NextResponse.json({ 
      success: true,
      message: "Withdrawal successful",
      new_savings_balance: newSavingsAmount,
      new_wallet_balance: newBalance
    })
  } catch (error) {
    console.error("[v0] Savings withdrawal error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
