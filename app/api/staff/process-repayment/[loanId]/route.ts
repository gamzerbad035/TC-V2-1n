import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { getStaffSession } from "@/lib/staff-auth"
import { sendEmail, RepaymentSuccessEmail, RepaymentFailedEmail } from "@/lib/email"

export const dynamic = "force-dynamic"

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ loanId: string }> }
) {
  console.log("[v0] Process repayment API called")
  
  try {
    const { loanId } = await params
    const session = await getStaffSession()
    
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    if (session.role !== "loan_officer" && session.role !== "admin") {
      return NextResponse.json({ error: "Forbidden - Loan officer access required" }, { status: 403 })
    }

    const supabase = createAdminClient()

    // Fetch loan with member details
    const { data: loan, error: loanError } = await supabase
      .from("loans")
      .select("*, members(id, full_name, email, phone), loan_types(code, name)")
      .eq("id", loanId)
      .single()

    if (loanError || !loan) {
      return NextResponse.json({ error: "Loan not found" }, { status: 404 })
    }

    if (loan.outstanding_balance <= 0) {
      return NextResponse.json({ error: "Loan already fully paid" }, { status: 400 })
    }

    // Get member wallet
    const { data: memberWallet } = await supabase
      .from("wallets")
      .select("*")
      .eq("member_id", loan.member_id)
      .single()

    if (!memberWallet) {
      return NextResponse.json({ 
        error: "Member wallet not found",
        message: "Cannot process repayment - member has no wallet" 
      }, { status: 400 })
    }

    // Calculate payment amount (monthly payment or remaining balance, whichever is smaller)
    const monthlyPayment = loan.monthly_payment || (loan.outstanding_balance / (loan.duration_months || 1))
    const paymentAmount = Math.min(monthlyPayment, loan.outstanding_balance, memberWallet.balance)

    if (paymentAmount <= 0 || memberWallet.balance < paymentAmount) {
      // Send notification about insufficient funds
      if (loan.members?.email) {
        await sendEmail({
          to: loan.members.email,
          subject: "Loan Repayment - Insufficient Funds",
          react: RepaymentFailedEmail({
            memberName: loan.members.full_name,
            loanAmount: loan.loan_amount,
            paymentAmount,
            walletBalance: memberWallet.balance,
            dueDate: loan.payment_due_date,
          }),
        })
      }

      return NextResponse.json({ 
        error: "Insufficient funds in member wallet",
        message: `Member has ${memberWallet.balance} but needs ${paymentAmount}`,
        required: paymentAmount,
        available: memberWallet.balance,
      }, { status: 400 })
    }

    // Get cooperative wallet
    const { data: coopWallet } = await supabase
      .from("wallets")
      .select("*")
      .eq("organization_id", loan.organization_id)
      .is("member_id", null)
      .single()

    if (!coopWallet) {
      return NextResponse.json({ error: "Cooperative wallet not found" }, { status: 500 })
    }

    // Perform the transaction
    const newMemberBalance = memberWallet.balance - paymentAmount
    const newCoopBalance = coopWallet.balance + paymentAmount
    const newOutstandingBalance = loan.outstanding_balance - paymentAmount

    // Update member wallet
    await supabase
      .from("wallets")
      .update({ 
        balance: newMemberBalance,
        total_withdrawals: (memberWallet.total_withdrawals || 0) + paymentAmount,
        updated_at: new Date().toISOString(),
      })
      .eq("id", memberWallet.id)

    // Update cooperative wallet
    await supabase
      .from("wallets")
      .update({ 
        balance: newCoopBalance,
        total_deposits: (coopWallet.total_deposits || 0) + paymentAmount,
        updated_at: new Date().toISOString(),
      })
      .eq("id", coopWallet.id)

    // Update loan
    const newStatus = newOutstandingBalance <= 0 ? "completed" : "active"
    await supabase
      .from("loans")
      .update({ 
        outstanding_balance: newOutstandingBalance,
        status: newStatus,
        last_payment_date: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", loanId)

    // Record transactions
    // Member debit transaction
    await supabase.from("transactions").insert({
      organization_id: loan.organization_id,
      member_id: loan.member_id,
      wallet_id: memberWallet.id,
      loan_id: loanId,
      transaction_type: "loan_repayment",
      amount: paymentAmount,
      balance_before: memberWallet.balance,
      balance_after: newMemberBalance,
      description: `Loan repayment - ${loan.loan_types?.code || "Loan"} (Processed by ${session.email})`,
      status: "completed",
      created_by: session.staffId,
    })

    // Cooperative credit transaction
    await supabase.from("transactions").insert({
      organization_id: loan.organization_id,
      wallet_id: coopWallet.id,
      loan_id: loanId,
      transaction_type: "loan_repayment_received",
      amount: paymentAmount,
      balance_before: coopWallet.balance,
      balance_after: newCoopBalance,
      description: `Loan repayment received from ${loan.members?.full_name} - ${loan.loan_types?.code || "Loan"}`,
      status: "completed",
      created_by: session.staffId,
    })

    // Log the action
    await supabase.from("system_logs").insert({
      organization_id: loan.organization_id,
      action_type: "loan_repayment_processed",
      actor_type: "staff",
      actor_id: session.staffId,
      actor_name: session.email,
      target_type: "loan",
      target_id: loanId,
      details: {
        payment_amount: paymentAmount,
        remaining_balance: newOutstandingBalance,
        member_id: loan.member_id,
        member_name: loan.members?.full_name,
        loan_status: newStatus,
      },
      ip_address: request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "unknown",
    })

    // Send success notification
    if (loan.members?.email) {
      await sendEmail({
        to: loan.members.email,
        subject: "Loan Repayment Successful",
        react: RepaymentSuccessEmail({
          memberName: loan.members.full_name,
          paymentAmount,
          remainingBalance: newOutstandingBalance,
          newWalletBalance: newMemberBalance,
          loanType: loan.loan_types?.name || "Loan",
        }),
      })
    }

    console.log("[v0] Repayment processed successfully:", { paymentAmount, newOutstandingBalance })

    return NextResponse.json({
      success: true,
      message: newStatus === "completed" 
        ? "Loan fully repaid!" 
        : `Payment of ${paymentAmount} processed. Remaining: ${newOutstandingBalance}`,
      payment_amount: paymentAmount,
      remaining_balance: newOutstandingBalance,
      loan_status: newStatus,
    })
  } catch (error) {
    console.error("[v0] Process repayment error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
