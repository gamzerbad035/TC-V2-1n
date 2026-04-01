import { createAdminClient } from "@/lib/supabase/server"
import { getMemberSession } from "@/lib/member-auth"
import { NextResponse } from "next/server"

export const dynamic = "force-dynamic"

// POST - Withdraw from savings plan to wallet
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: savingsPlanId } = await params
  
  const session = await getMemberSession()
  if (!session || !session.memberId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const supabase = createAdminClient()
  const memberId = session.memberId
  const organizationId = session.organizationId

  const body = await request.json()
  const { amount } = body

  if (!amount || Number(amount) <= 0) {
    return NextResponse.json({ error: "Invalid amount" }, { status: 400 })
  }

  const withdrawAmount = Number(amount)

  // Get savings plan
  const { data: savingsPlan, error: planError } = await supabase
    .from("savings_plans")
    .select("*")
    .eq("id", savingsPlanId)
    .eq("member_id", memberId)
    .single()

  if (planError || !savingsPlan) {
    return NextResponse.json({ error: "Savings plan not found" }, { status: 404 })
  }

  // Check if plan is locked
  if (savingsPlan.lock_until_target && Number(savingsPlan.current_amount) < Number(savingsPlan.target_amount)) {
    return NextResponse.json(
      {
        error: "This savings plan is locked until target is reached",
        targetAmount: savingsPlan.target_amount,
        currentAmount: savingsPlan.current_amount,
      },
      { status: 400 }
    )
  }

  if (Number(savingsPlan.current_amount) < withdrawAmount) {
    return NextResponse.json({ error: "Insufficient savings balance" }, { status: 400 })
  }

  // Get wallet
  const { data: wallet, error: walletError } = await supabase
    .from("member_wallets")
    .select("*")
    .eq("member_id", memberId)
    .single()

  if (walletError || !wallet) {
    return NextResponse.json({ error: "Wallet not found" }, { status: 404 })
  }

  const currentSavingsBalance = Number(savingsPlan.current_amount) || 0
  const newSavingsBalance = currentSavingsBalance - withdrawAmount
  const currentWalletBalance = Number(wallet.balance) || 0
  const newWalletBalance = currentWalletBalance + withdrawAmount

  // 1. Update savings plan balance
  const { error: savingsUpdateError } = await supabase
    .from("savings_plans")
    .update({
      current_amount: newSavingsBalance,
      updated_at: new Date().toISOString(),
    })
    .eq("id", savingsPlanId)

  if (savingsUpdateError) {
    console.error("Savings update error:", savingsUpdateError)
    return NextResponse.json({ error: "Failed to debit savings" }, { status: 500 })
  }

  // 2. Update wallet balance
  const { error: walletUpdateError } = await supabase
    .from("member_wallets")
    .update({
      balance: newWalletBalance,
      total_deposits: Number(wallet.total_deposits || 0) + withdrawAmount,
      updated_at: new Date().toISOString(),
    })
    .eq("id", wallet.id)

  if (walletUpdateError) {
    console.error("Wallet update error:", walletUpdateError)
    // Rollback savings update
    await supabase
      .from("savings_plans")
      .update({
        current_amount: currentSavingsBalance,
      })
      .eq("id", savingsPlanId)
    return NextResponse.json({ error: "Failed to credit wallet" }, { status: 500 })
  }

  // 3. Record transaction
  await supabase.from("transactions").insert({
    organization_id: organizationId,
    member_id: memberId,
    wallet_id: wallet.id,
    transaction_type: "savings_withdrawal",
    amount: withdrawAmount,
    balance_before: currentWalletBalance,
    balance_after: newWalletBalance,
    description: `Withdrawal from savings: ${savingsPlan.plan_name}`,
    status: "completed",
    metadata: { savings_plan_id: savingsPlanId },
  })

  return NextResponse.json({
    success: true,
    message: `Successfully withdrew ${withdrawAmount.toLocaleString()} from ${savingsPlan.plan_name}`,
    newSavingsBalance,
    newWalletBalance,
  })
}
