import { createClient } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

// POST - Withdraw from savings plan to wallet
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: savingsPlanId } = await params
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
    .eq("member_id", member.id)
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
    .eq("member_id", member.id)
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

  // 3. Record savings transaction
  await supabase.from("savings_transactions").insert({
    savings_plan_id: savingsPlanId,
    member_id: member.id,
    organization_id: member.organization_id,
    transaction_type: "withdrawal",
    amount: withdrawAmount,
    balance_before: currentSavingsBalance,
    balance_after: newSavingsBalance,
    description: `Withdrawal from ${savingsPlan.name} to wallet`,
    source: "wallet",
    reference: `SAVW-${Date.now()}`,
    status: "completed",
  })

  // 4. Record wallet transaction
  await supabase.from("wallet_transactions").insert({
    member_id: member.id,
    organization_id: member.organization_id,
    wallet_id: wallet.id,
    transaction_type: "savings_withdrawal",
    amount: withdrawAmount,
    balance_before: currentWalletBalance,
    balance_after: newWalletBalance,
    description: `Transfer from savings: ${savingsPlan.name}`,
    reference: `SAVW-${Date.now()}`,
    status: "completed",
  })

  return NextResponse.json({
    success: true,
    message: `Successfully withdrew ${withdrawAmount.toLocaleString()} from ${savingsPlan.name}`,
    newSavingsBalance,
    newWalletBalance,
  })
}
