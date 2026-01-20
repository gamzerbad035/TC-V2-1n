import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"

export async function POST(request: Request) {
  try {
    const { organizationId, memberId, amount, description, adminId, adminName } = await request.json()

    if (!organizationId || !memberId || !amount || amount <= 0) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    }

    const adminClient = createAdminClient()

    // Get cooperative wallet
    const { data: coopWallet } = await adminClient
      .from("cooperative_wallets")
      .select("*")
      .eq("organization_id", organizationId)
      .single()

    if (!coopWallet) {
      return NextResponse.json({ error: "Cooperative wallet not found" }, { status: 404 })
    }

    if (Number(coopWallet.balance) < amount) {
      return NextResponse.json({ error: "Insufficient cooperative wallet balance" }, { status: 400 })
    }

    // Get or create member wallet
    let { data: memberWallet } = await adminClient
      .from("member_wallets")
      .select("*")
      .eq("member_id", memberId)
      .eq("organization_id", organizationId)
      .maybeSingle()

    if (!memberWallet) {
      const { data: newWallet } = await adminClient
        .from("member_wallets")
        .insert({
          member_id: memberId,
          organization_id: organizationId,
          balance: 0,
          total_deposits: 0,
          total_withdrawals: 0,
        })
        .select()
        .single()

      memberWallet = newWallet
    }

    if (!memberWallet) {
      return NextResponse.json({ error: "Failed to get/create member wallet" }, { status: 500 })
    }

    // Get member info
    const { data: member } = await adminClient
      .from("members")
      .select("full_name, member_id")
      .eq("id", memberId)
      .single()

    const newCoopBalance = Number(coopWallet.balance) - amount
    const newMemberBalance = Number(memberWallet.balance) + amount

    // Update cooperative wallet
    await adminClient
      .from("cooperative_wallets")
      .update({
        balance: newCoopBalance,
        total_loans_disbursed: Number(coopWallet.total_loans_disbursed) + amount,
        updated_at: new Date().toISOString(),
      })
      .eq("id", coopWallet.id)

    // Update member wallet
    await adminClient
      .from("member_wallets")
      .update({
        balance: newMemberBalance,
        total_deposits: Number(memberWallet.total_deposits) + amount,
        updated_at: new Date().toISOString(),
      })
      .eq("id", memberWallet.id)

    // Record transaction for cooperative (debit)
    await adminClient.from("transactions").insert({
      organization_id: organizationId,
      wallet_id: coopWallet.id,
      member_id: memberId,
      transaction_type: "loan_disbursement",
      amount: amount,
      balance_before: coopWallet.balance,
      balance_after: newCoopBalance,
      description: description || `Transfer to ${member?.full_name || "member"}`,
      status: "completed",
      metadata: {
        transfer_type: "cooperative_to_member",
        recipient_member_id: member?.member_id,
        recipient_name: member?.full_name,
        admin_id: adminId,
        admin_name: adminName,
      },
    })

    // Record transaction for member (credit)
    await adminClient.from("transactions").insert({
      organization_id: organizationId,
      wallet_id: memberWallet.id,
      member_id: memberId,
      transaction_type: "deposit",
      amount: amount,
      balance_before: memberWallet.balance,
      balance_after: newMemberBalance,
      description: description || "Cooperative fund transfer",
      status: "completed",
      metadata: {
        transfer_type: "from_cooperative",
        admin_id: adminId,
        admin_name: adminName,
      },
    })

    return NextResponse.json({
      success: true,
      newCoopBalance,
      newMemberBalance,
      memberName: member?.full_name,
    })
  } catch (error) {
    console.error("Transfer to member error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
