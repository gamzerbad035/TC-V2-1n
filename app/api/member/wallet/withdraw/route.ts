import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"

export async function POST(request: Request) {
  try {
    const { memberId, amount, description, bankDetails } = await request.json()

    if (!memberId || !amount || amount <= 0) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    }

    const supabase = await createClient()

    // Get member and wallet
    const { data: member } = await supabase.from("members").select("*, member_wallets(*)").eq("id", memberId).single()

    if (!member || !member.member_wallets || member.member_wallets.length === 0) {
      return NextResponse.json({ error: "Member or wallet not found" }, { status: 404 })
    }

    const wallet = member.member_wallets[0]

    if (Number(wallet.balance) < Number(amount)) {
      return NextResponse.json({ error: "Insufficient funds" }, { status: 400 })
    }

    const newBalance = Number(wallet.balance) - Number(amount)
    const newTotalWithdrawals = Number(wallet.total_withdrawals) + Number(amount)

    // Update wallet
    const { error: updateError } = await supabase
      .from("member_wallets")
      .update({
        balance: newBalance,
        total_withdrawals: newTotalWithdrawals,
        updated_at: new Date().toISOString(),
      })
      .eq("id", wallet.id)

    if (updateError) {
      console.error("[v0] Member wallet update error:", updateError)
      return NextResponse.json({ error: "Failed to update wallet" }, { status: 500 })
    }

    // Record transaction
    await supabase.from("transactions").insert({
      organization_id: member.organization_id,
      member_id: memberId,
      wallet_id: wallet.id,
      transaction_type: "member_withdrawal",
      amount: amount,
      balance_before: wallet.balance,
      balance_after: newBalance,
      description: description || "Member wallet withdrawal",
      payment_method: "bank_transfer",
      status: "pending",
      metadata: {
        bank_details: bankDetails,
        withdrawal_request_date: new Date().toISOString(),
      },
    })

    // Notify admin
    await supabase.from("notifications").insert({
      organization_id: member.organization_id,
      member_id: memberId,
      title: "Withdrawal Request",
      message: `${member.full_name} requested withdrawal of ₦${Number(amount).toLocaleString()}`,
      notification_type: "withdrawal_request",
      is_read: false,
    })

    return NextResponse.json({ success: true, newBalance })
  } catch (error) {
    console.error("[v0] Member withdrawal error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
