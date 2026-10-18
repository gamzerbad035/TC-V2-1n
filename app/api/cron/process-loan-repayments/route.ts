import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"

// This endpoint should be called by a cron job daily (e.g., Vercel Cron Jobs)
export async function GET(request: Request) {
  try {
    // Verify cron secret for security
    const authHeader = request.headers.get("authorization")
    if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const supabase = createAdminClient()

    // Get all loans due for repayment
    const { data: dueLoans, error: loansError } = await supabase
      .from("loans")
      .select("*, members(id, full_name, email)")
      .eq("status", "disbursed")
      .lte("due_date", new Date().toISOString())
      .gt("balance", 0)

    if (loansError) {
      console.error("Error fetching due loans:", loansError)
      return NextResponse.json({ error: "Failed to fetch due loans" }, { status: 500 })
    }

    let successCount = 0
    let failureCount = 0
    const results = []

    for (const loan of dueLoans || []) {
      try {
        const repaymentAmount = loan.monthly_payment

        // Get member wallet
        const { data: memberWallet } = await supabase
          .from("member_wallets")
          .select("*")
          .eq("member_id", loan.member_id)
          .single()

        if (!memberWallet || memberWallet.balance < repaymentAmount) {
          // Insufficient balance - create notification
          await supabase.from("notifications").insert({
            organization_id: loan.organization_id,
            member_id: loan.member_id,
            notification_type: "loan_repayment_failed",
            title: "Loan Repayment Failed",
            message: `Your loan repayment of ₦${repaymentAmount.toLocaleString()} could not be processed due to insufficient savings balance. Please deposit funds immediately.`,
            related_entity_type: "loan",
            related_entity_id: loan.id,
            is_read: false,
          })
          failureCount++
          results.push({ loanId: loan.id, status: "insufficient_balance" })
          continue
        }

        // Get cooperative wallet
        const { data: coopWallet } = await supabase
          .from("cooperative_wallets")
          .select("*")
          .eq("organization_id", loan.organization_id)
          .single()

        if (!coopWallet) {
          failureCount++
          results.push({ loanId: loan.id, status: "coop_wallet_not_found" })
          continue
        }

        const memberBalanceBefore = memberWallet.balance
        const coopBalanceBefore = coopWallet.balance

        // Deduct from member wallet
        await supabase
          .from("member_wallets")
          .update({
            balance: memberWallet.balance - repaymentAmount,
            total_withdrawals: (memberWallet.total_withdrawals || 0) + repaymentAmount,
            updated_at: new Date().toISOString(),
          })
          .eq("id", memberWallet.id)

        // Credit cooperative wallet
        await supabase
          .from("cooperative_wallets")
          .update({
            balance: coopWallet.balance + repaymentAmount,
            total_repayments_received: (coopWallet.total_repayments_received || 0) + repaymentAmount,
            updated_at: new Date().toISOString(),
          })
          .eq("id", coopWallet.id)

        // Update loan
        const newBalance = loan.balance - repaymentAmount
        const newStatus = newBalance <= 0 ? "completed" : "disbursed"

        await supabase
          .from("loans")
          .update({
            amount_paid: loan.amount_paid + repaymentAmount,
            balance: newBalance,
            status: newStatus,
            updated_at: new Date().toISOString(),
          })
          .eq("id", loan.id)

        // Create repayment record
        await supabase.from("repayments").insert({
          loan_id: loan.id,
          organization_id: loan.organization_id,
          amount: repaymentAmount,
          payment_date: new Date().toISOString(),
          payment_method: "auto_deduction",
          reference_number: `AUTO-${loan.id}-${new Date().toISOString().split("T")[0]}`,
        })

        // Create member wallet transaction
        await supabase.from("transactions").insert({
          organization_id: loan.organization_id,
          member_id: loan.member_id,
          wallet_id: memberWallet.id,
          loan_id: loan.id,
          transaction_type: "loan_repayment",
          amount: -repaymentAmount,
          balance_before: memberBalanceBefore,
          balance_after: memberBalanceBefore - repaymentAmount,
          description: "Automatic loan repayment deduction",
          status: "completed",
          payment_method: "auto_deduction",
        })

        // Create cooperative wallet transaction
        await supabase.from("transactions").insert({
          organization_id: loan.organization_id,
          wallet_id: coopWallet.id,
          loan_id: loan.id,
          transaction_type: "loan_repayment_received",
          amount: repaymentAmount,
          balance_before: coopBalanceBefore,
          balance_after: coopBalanceBefore + repaymentAmount,
          description: `Loan repayment from ${(loan.members as any)?.full_name || "member"}`,
          status: "completed",
        })

        // Create notification
        await supabase.from("notifications").insert({
          organization_id: loan.organization_id,
          member_id: loan.member_id,
          notification_type: "loan_repayment",
          title: newStatus === "completed" ? "Loan Fully Repaid!" : "Loan Repayment Processed",
          message:
            newStatus === "completed"
              ? `Congratulations! Your loan has been fully repaid. Final payment of ₦${repaymentAmount.toLocaleString()} has been deducted from your savings.`
              : `A repayment of ₦${repaymentAmount.toLocaleString()} has been automatically deducted from your savings for loan repayment.`,
          related_entity_type: "loan",
          related_entity_id: loan.id,
          is_read: false,
        })

        successCount++
        results.push({ loanId: loan.id, status: "success" })
      } catch (error) {
        console.error(`Error processing loan ${loan.id}:`, error)
        failureCount++
        results.push({ loanId: loan.id, status: "error", error: String(error) })
      }
    }

    return NextResponse.json({
      success: true,
      processed: dueLoans?.length || 0,
      successCount,
      failureCount,
      results,
    })
  } catch (error) {
    console.error("Cron job error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

