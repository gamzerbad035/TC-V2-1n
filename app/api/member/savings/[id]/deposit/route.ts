import { createAdminClient } from "@/lib/supabase/server"
import { getMemberSession } from "@/lib/member-auth"
import { NextResponse } from "next/server"

export const dynamic = "force-dynamic"

// POST - Deposit to savings plan from wallet
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: savingsPlanId } = await params
  
  const session = await getMemberSession()
  if (!session || !session.memberId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const supabase = createAdminClient()
  
  // Use member data from session - organizationId is the UUID, cooperativeId is the string ID
  const memberId = session.memberId
  const organizationId = session.organizationId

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
    .eq("member_id", memberId)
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
    .eq("member_id", memberId)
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
    console.error("[v0] Wallet update error:", {
      error: walletUpdateError.message,
      code: walletUpdateError.code,
      walletId: wallet.id,
      memberId,
      depositAmount,
      newWalletBalance,
    })
    return NextResponse.json({ 
      error: "Failed to debit wallet. Transaction aborted.", 
      details: walletUpdateError.message 
    }, { status: 500 })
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
    console.error("[v0] Savings update error:", {
      error: savingsUpdateError.message,
      code: savingsUpdateError.code,
      savingsPlanId,
      memberId,
      newSavingsBalance,
    })
    
    // Rollback wallet update
    const { error: rollbackError } = await supabase
      .from("member_wallets")
      .update({
        balance: currentWalletBalance,
        total_withdrawals: Number(wallet.total_withdrawals || 0),
      })
      .eq("id", wallet.id)
    
    if (rollbackError) {
      console.error("[v0] Rollback error:", rollbackError)
    }
    
    return NextResponse.json({ 
      error: "Failed to credit savings. Transaction has been rolled back.", 
      details: savingsUpdateError.message 
    }, { status: 500 })
  }

  // 3. Record transaction in main transactions table
  await supabase.from("transactions").insert({
    organization_id: organizationId,
    member_id: memberId,
    wallet_id: wallet.id,
    transaction_type: "savings_deposit",
    amount: depositAmount,
    balance_before: currentWalletBalance,
    balance_after: newWalletBalance,
    description: `Transfer to savings: ${savingsPlan.plan_name}`,
    status: "completed",
    metadata: { savings_plan_id: savingsPlanId },
  })

  return NextResponse.json({
    success: true,
    message: `Successfully deposited ${depositAmount.toLocaleString()} to ${savingsPlan.plan_name}`,
    newSavingsBalance,
    newWalletBalance,
    targetReached: newSavingsBalance >= Number(savingsPlan.target_amount),
  })
}
