import { NextResponse } from "next/server"
import { getMemberSession } from "@/lib/member-session"
import { createAdminClient } from "@/lib/supabase/server"

export async function POST(request: Request) {
  try {
    const session = await getMemberSession()
    if (!session) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 })
    }

    const body = await request.json()
    const { loanId, amount } = body

    if (!loanId) {
      return NextResponse.json({ error: "Loan ID is required" }, { status: 400 })
    }

    if (!amount || amount <= 0) {
      return NextResponse.json({ error: "Invalid repayment amount" }, { status: 400 })
    }

    const supabase = createAdminClient()

    // Get member details with wallet balance
    const { data: member, error: memberError } = await supabase
      .from("members")
      .select("*, member_wallets(*)")
      .eq("id", session.memberDbId)
      .single()

    if (memberError || !member) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 })
    }

    // Get loan details
    const { data: loan, error: loanError } = await supabase
      .from("loans")
      .select("*")
      .eq("id", loanId)
      .eq("member_id", member.id)
      .single()

    if (loanError || !loan) {
      return NextResponse.json({ error: "Loan not found" }, { status: 404 })
    }

    if (loan.status !== "active" && loan.status !== "disbursed") {
      return NextResponse.json({ error: "This loan is not active" }, { status: 400 })
    }

    // Check wallet balance
    const wallet = member.member_wallets?.[0]
    const walletBalance = wallet?.balance || member.account_balance || 0

    if (walletBalance < amount) {
      return NextResponse.json(
        {
          error: `Insufficient balance. Your balance is ₦${Number(walletBalance).toLocaleString()}`,
        },
        { status: 400 },
      )
    }

    // Calculate remaining balance after repayment
    const totalRepaid = Number(loan.total_repaid || 0) + amount
    const remainingBalance = Number(loan.total_repayment || loan.loan_amount) - totalRepaid
    const isFullyPaid = remainingBalance <= 0

    // Deduct from wallet
    const newBalance = walletBalance - amount

    // Update wallet balance
    if (wallet) {
      await supabase
        .from("member_wallets")
        .update({
          balance: newBalance,
          total_withdrawals: Number(wallet.total_withdrawals || 0) + amount,
          updated_at: new Date().toISOString(),
        })
        .eq("id", wallet.id)
    }

    // Also update member's account_balance
    await supabase.from("members").update({ account_balance: newBalance }).eq("id", member.id)

    // Create repayment record
    const { data: repayment, error: repaymentError } = await supabase
      .from("repayments")
      .insert({
        loan_id: loanId,
        organization_id: member.organization_id,
        amount: amount,
        payment_method: "wallet",
        payment_date: new Date().toISOString(),
        reference_number: `REP-${Date.now()}`,
      })
      .select()
      .single()

    if (repaymentError) {
      console.error("Repayment creation error:", repaymentError)
      return NextResponse.json({ error: "Failed to create repayment record" }, { status: 500 })
    }

    // Create transaction record
    await supabase.from("transactions").insert({
      member_id: member.id,
      organization_id: member.organization_id,
      wallet_id: wallet?.id,
      transaction_type: "loan_repayment",
      amount: amount,
      balance_before: walletBalance,
      balance_after: newBalance,
      status: "completed",
      payment_method: "wallet",
      payment_reference: repayment.reference_number,
      description: `Loan repayment - ${loan.purpose || "Loan"}`,
      loan_id: loanId,
    })

    // Update loan status
    await supabase
      .from("loans")
      .update({
        total_repaid: totalRepaid,
        status: isFullyPaid ? "completed" : loan.status,
      })
      .eq("id", loanId)

    // Create notification
    await supabase.from("notifications").insert({
      organization_id: member.organization_id,
      member_id: member.id,
      notification_type: "loan_repayment",
      title: isFullyPaid ? "Loan Fully Repaid" : "Loan Repayment Received",
      message: isFullyPaid
        ? `Congratulations! Your loan has been fully repaid.`
        : `Your repayment of ₦${amount.toLocaleString()} has been received. Remaining: ₦${remainingBalance.toLocaleString()}`,
      related_entity_type: "loan",
      related_entity_id: loanId,
    })

    return NextResponse.json({
      success: true,
      message: isFullyPaid ? "Loan fully repaid!" : "Repayment successful",
      newBalance,
      remainingLoanBalance: Math.max(0, remainingBalance),
      isFullyPaid,
    })
  } catch (error) {
    console.error("Loan repay error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
