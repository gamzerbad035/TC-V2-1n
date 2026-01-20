import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const { amount, staffId, staffName, organizationId, memberId } = await request.json()

    if (!amount || amount <= 0) {
      return NextResponse.json({ error: "Invalid amount" }, { status: 400 })
    }

    const adminClient = createAdminClient()

    // Get loan details
    const { data: loan, error: loanError } = await adminClient
      .from("loans")
      .select("*, members(id, full_name, email, phone)")
      .eq("id", id)
      .single()

    if (loanError || !loan) {
      return NextResponse.json({ error: "Loan not found" }, { status: 404 })
    }

    if (loan.status !== "disbursed") {
      return NextResponse.json({ error: "Can only deduct from disbursed loans" }, { status: 400 })
    }

    // Get member wallet
    const { data: memberWallet } = await adminClient
      .from("member_wallets")
      .select("*")
      .eq("member_id", loan.member_id)
      .single()

    if (!memberWallet) {
      return NextResponse.json({ error: "Member wallet not found" }, { status: 404 })
    }

    if (memberWallet.balance < amount) {
      return NextResponse.json({ error: "Insufficient member wallet balance" }, { status: 400 })
    }

    // Deduct from member wallet
    const newMemberBalance = memberWallet.balance - amount
    const { error: memberUpdateError } = await adminClient
      .from("member_wallets")
      .update({
        balance: newMemberBalance,
        total_withdrawals: memberWallet.total_withdrawals + amount,
        updated_at: new Date().toISOString(),
      })
      .eq("id", memberWallet.id)

    if (memberUpdateError) {
      return NextResponse.json({ error: "Failed to deduct from member wallet" }, { status: 500 })
    }

    // Credit cooperative wallet
    const { data: coopWallet } = await adminClient
      .from("cooperative_wallets")
      .select("*")
      .eq("organization_id", loan.organization_id)
      .single()

    if (coopWallet) {
      await adminClient
        .from("cooperative_wallets")
        .update({
          balance: coopWallet.balance + amount,
          total_repayments_received: (coopWallet.total_repayments_received || 0) + amount,
          updated_at: new Date().toISOString(),
        })
        .eq("id", coopWallet.id)
    }

    // Update loan balance
    const newLoanBalance = Math.max(0, (loan.balance || 0) - amount)
    const newAmountPaid = (loan.amount_paid || 0) + amount
    const loanStatus = newLoanBalance <= 0 ? "completed" : "disbursed"

    const { error: loanUpdateError } = await adminClient
      .from("loans")
      .update({
        balance: newLoanBalance,
        amount_paid: newAmountPaid,
        status: loanStatus,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)

    if (loanUpdateError) {
      return NextResponse.json({ error: "Failed to update loan" }, { status: 500 })
    }

    // Record repayment
    await adminClient.from("repayments").insert({
      loan_id: loan.id,
      organization_id: loan.organization_id,
      amount: amount,
      payment_date: new Date().toISOString(),
      payment_method: "wallet_deduction",
      reference_number: `REP-${Date.now()}`,
    })

    // Record transaction
    await adminClient.from("transactions").insert({
      organization_id: loan.organization_id,
      member_id: loan.member_id,
      wallet_id: memberWallet.id,
      loan_id: loan.id,
      transaction_type: "loan_repayment",
      amount: amount,
      balance_before: memberWallet.balance,
      balance_after: newMemberBalance,
      description: `Loan repayment deduction`,
      status: "completed",
    })

    // Log activity
    await adminClient.from("staff_activity_logs").insert({
      organization_id: loan.organization_id,
      staff_name: staffName,
      staff_role: "loan_officer",
      action: "Loan Repayment Deducted",
      action_category: "loan_management",
      target_type: "loan",
      target_id: loan.id,
      target_name: loan.members?.full_name,
      details: { amount, new_balance: newLoanBalance, loan_status: loanStatus },
    })

    return NextResponse.json({
      success: true,
      message: loanStatus === "completed" ? "Loan fully paid!" : "Repayment deducted successfully",
      newBalance: newLoanBalance,
      loanStatus,
    })
  } catch (error) {
    console.error("Deduct repayment error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
