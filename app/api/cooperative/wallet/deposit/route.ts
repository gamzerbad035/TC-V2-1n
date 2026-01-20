import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"

export async function POST(request: Request) {
  try {
    const { organizationId, amount, description, paymentMethod } = await request.json()

    if (!organizationId || !amount || amount <= 0) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    }

    const supabase = await createClient()

    // Get current wallet
    const { data: wallet, error: walletError } = await supabase
      .from("cooperative_wallets")
      .select("*")
      .eq("organization_id", organizationId)
      .single()

    if (walletError || !wallet) {
      return NextResponse.json({ error: "Wallet not found" }, { status: 404 })
    }

    const newBalance = Number(wallet.balance) + Number(amount)
    const newTotalDeposits = Number(wallet.total_deposits) + Number(amount)

    // Update wallet
    const { error: updateError } = await supabase
      .from("cooperative_wallets")
      .update({
        balance: newBalance,
        total_deposits: newTotalDeposits,
        updated_at: new Date().toISOString(),
      })
      .eq("id", wallet.id)

    if (updateError) {
      console.error("[v0] Wallet update error:", updateError)
      return NextResponse.json({ error: "Failed to update wallet" }, { status: 500 })
    }

    // Record transaction
    await supabase.from("transactions").insert({
      organization_id: organizationId,
      wallet_id: wallet.id,
      transaction_type: "cooperative_deposit",
      amount: amount,
      balance_before: wallet.balance,
      balance_after: newBalance,
      description: description || "Cooperative wallet deposit",
      payment_method: paymentMethod || "bank_transfer",
      status: "completed",
      metadata: {
        deposit_type: "cooperative_funding",
      },
    })

    return NextResponse.json({ success: true, newBalance })
  } catch (error) {
    console.error("[v0] Deposit error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
