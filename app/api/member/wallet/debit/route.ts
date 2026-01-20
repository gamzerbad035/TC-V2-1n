import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"

export async function POST(request: Request) {
  try {
    const { memberId, amount, description, loanId, staffId, staffName, organizationId } = await request.json()

    if (!memberId || !amount || amount <= 0 || !staffId) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    }

    const supabase = await createClient()

    // Verify staff permissions (loan officer)
    const { data: staff } = await supabase
      .from("cooperative_users")
      .select("role")
      .eq("id", staffId)
      .eq("organization_id", organizationId)
      .single()

    if (!staff || staff.role !== "loan_officer") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 })
    }

    // Get member and wallet
    const { data: member } = await supabase.from("members").select("*, member_wallets(*)").eq("id", memberId).single()

    if (!member || !member.member_wallets || member.member_wallets.length === 0) {
      return NextResponse.json({ error: "Member or wallet not found" }, { status: 404 })
    }

    const wallet = member.member_wallets[0]

    if (Number(wallet.balance) < Number(amount)) {
      return NextResponse.json({ error: "Insufficient member funds" }, { status: 400 })
    }

    const newBalance = Number(wallet.balance) - Number(amount)
    const newTotalWithdrawals = Number(wallet.total_withdrawals) + Number(amount)

    // Update member wallet
    const { error: updateError } = await supabase
      .from("member_wallets")
      .update({
        balance: newBalance,
        total_withdrawals: newTotalWithdrawals,
        updated_at: new Date().toISOString(),
      })
      .eq("id", wallet.id)

    if (updateError) {
      console.error("[v0] Member wallet debit error:", updateError)
      return NextResponse.json({ error: "Failed to debit wallet" }, { status: 500 })
    }

    // Credit cooperative wallet
    const { data: coopWallet } = await supabase
      .from("cooperative_wallets")
      .select("*")
      .eq("organization_id", organizationId)
      .single()

    if (coopWallet) {
      const newCoopBalance = Number(coopWallet.balance) + Number(amount)
      const newTotalRepayments = Number(coopWallet.total_repayments_received) + Number(amount)

      await supabase
        .from("cooperative_wallets")
        .update({
          balance: newCoopBalance,
          total_repayments_received: newTotalRepayments,
          updated_at: new Date().toISOString(),
        })
        .eq("id", coopWallet.id)

      // Record cooperative transaction
      await supabase.from("transactions").insert({
        organization_id: organizationId,
        wallet_id: coopWallet.id,
        transaction_type: "loan_repayment",
        amount: amount,
        balance_before: coopWallet.balance,
        balance_after: newCoopBalance,
        description: description || `Loan repayment from ${member.full_name}`,
        loan_id: loanId,
        status: "completed",
        metadata: {
          member_id: member.member_id,
          debited_by: staffName,
          staff_id: staffId,
        },
      })
    }

    // Record member transaction
    await supabase.from("transactions").insert({
      organization_id: organizationId,
      member_id: memberId,
      wallet_id: wallet.id,
      transaction_type: "loan_repayment_debit",
      amount: amount,
      balance_before: wallet.balance,
      balance_after: newBalance,
      description: description || "Loan repayment deducted",
      loan_id: loanId,
      status: "completed",
      metadata: {
        debited_by: staffName,
        staff_id: staffId,
      },
    })

    // Log activity
    await supabase.from("staff_activity_logs").insert({
      organization_id: organizationId,
      staff_name: staffName,
      staff_role: "loan_officer",
      action: "Wallet Debit",
      action_category: "financial",
      target_type: "member_wallet",
      target_id: wallet.id,
      target_name: member.full_name,
      details: {
        amount: amount,
        description: description,
        member_id: member.member_id,
        balance_after: newBalance,
        loan_id: loanId,
      },
    })

    // Notify member
    await supabase.from("notifications").insert({
      organization_id: organizationId,
      member_id: memberId,
      title: "Wallet Debit",
      message: `₦${Number(amount).toLocaleString()} has been debited from your wallet for loan repayment.`,
      notification_type: "wallet_debit",
      is_read: false,
    })

    return NextResponse.json({ success: true, newBalance })
  } catch (error) {
    console.error("[v0] Member wallet debit error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
