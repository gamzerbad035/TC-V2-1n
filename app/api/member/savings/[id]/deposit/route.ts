import { createClient } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

// POST - Deposit to savings plan from wallet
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

  const depositAmount = Number(amount)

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

  if (savingsPlan.status !== "active") {
    return NextResponse.json({ error: "Savings plan is not active" }, { status: 400 })
  }

  // Get wallet balance
  const { data: wallet, error: walletError } = await supabase
    .from("member_wallets")
    .select("*")
    .eq("member_id", member.id)
    .single()

  if (walletError || !wallet) {
    return NextResponse.json({ error: "Wallet not found" }, { status: 404 })
  }

  if (Number(wallet.balance) < depositAmount) {
    return NextResponse.json({ error: "Insufficient wallet balance" }, { status: 400 })
  }

  const currentSavingsBalance = Number(savingsPlan.current_amount) || 0
  const newSavingsBalance = currentSavingsBalance + depositAmount
  const currentWalletBalance = Number(wallet.balance) || 0
  const newWalletBalance = currentWalletBalance - depositAmount

  // Start transaction: debit wallet and credit savings
  // 1. Update wallet balance
  const { error: walletUpdateError } = await supabase
    .from("member_wallets")
    .update({
      balance: newWalletBalance,
      total_withdrawals: Number(wallet.total_withdrawals || 0) + depositAmount,
      updated_at: new Date().toISOString(),
    })
    .eq("id", wallet.id)

  if (walletUpdateError) {
    console.error("Wallet update error:", walletUpdateError)
    return NextResponse.json({ error: "Failed to debit wallet" }, { status: 500 })
  }

  // 2. Update savings plan balance
  const { error: savingsUpdateError } = await supabase
    .from("savings_plans")
    .update({
      current_amount: newSavingsBalance,
      updated_at: new Date().toISOString(),
      // Check if target reached
      status: newSavingsBalance >= Number(savingsPlan.target_amount) ? "completed" : "active",
      completed_at: newSavingsBalance >= Number(savingsPlan.target_amount) ? new Date().toISOString() : null,
    })
    .eq("id", savingsPlanId)

  if (savingsUpdateError) {
    console.error("Savings update error:", savingsUpdateError)
    // Rollback wallet update
    await supabase
      .from("member_wallets")
      .update({
        balance: currentWalletBalance,
        total_withdrawals: Number(wallet.total_withdrawals || 0),
      })
      .eq("id", wallet.id)
    return NextResponse.json({ error: "Failed to credit savings" }, { status: 500 })
  }

  // 3. Record savings transaction
  const { error: txError } = await supabase.from("savings_transactions").insert({
    savings_plan_id: savingsPlanId,
    member_id: member.id,
    organization_id: member.organization_id,
    transaction_type: "deposit",
    amount: depositAmount,
    balance_before: currentSavingsBalance,
    balance_after: newSavingsBalance,
    description: `Deposit from wallet to ${savingsPlan.name}`,
    source: "wallet",
    reference: `SAV-${Date.now()}`,
    status: "completed",
  })

  if (txError) {
    console.error("Savings transaction log error:", txError)
  }

  // 4. Record wallet transaction
  await supabase.from("wallet_transactions").insert({
    member_id: member.id,
    organization_id: member.organization_id,
    wallet_id: wallet.id,
    transaction_type: "savings_deposit",
    amount: -depositAmount,
    balance_before: currentWalletBalance,
    balance_after: newWalletBalance,
    description: `Transfer to savings: ${savingsPlan.name}`,
    reference: `SAV-${Date.now()}`,
    status: "completed",
  })

  return NextResponse.json({
    success: true,
    message: `Successfully deposited ${depositAmount.toLocaleString()} to ${savingsPlan.name}`,
    newSavingsBalance,
    newWalletBalance,
    targetReached: newSavingsBalance >= Number(savingsPlan.target_amount),
  })
}
