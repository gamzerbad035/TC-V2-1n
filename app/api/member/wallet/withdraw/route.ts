import { NextResponse } from "next/server"
import { createClient, createAdminClient } from "@/lib/supabase/server"
import { getMemberSession } from "@/lib/member-auth"

export async function POST(request: Request) {
  try {
    const session = await getMemberSession()
    
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { amount, description, bankDetails } = await request.json()
    const memberId = session.memberId

    if (!memberId || !amount || amount <= 0) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    }

    const adminClient = createAdminClient()

    // Get member
    const { data: member } = await adminClient.from("members").select("*").eq("id", memberId).single()

    if (!member) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 })
    }

    // Get wallet
    const { data: wallet } = await adminClient.from("member_wallets").select("*").eq("member_id", memberId).single()

    if (!wallet) {
      return NextResponse.json({ error: "Wallet not found" }, { status: 404 })
    }

    if (Number(wallet.balance) < Number(amount)) {
      return NextResponse.json({ error: "Insufficient funds" }, { status: 400 })
    }

    const newBalance = Number(wallet.balance) - Number(amount)
    const newTotalWithdrawals = Number(wallet.total_withdrawals) + Number(amount)

    // Update wallet
    const { error: updateError } = await adminClient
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
    await adminClient.from("transactions").insert({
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
    await adminClient.from("notifications").insert({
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
