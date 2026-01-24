import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import { getStaffSession } from "@/lib/staff-auth"

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params

    console.log("[v0] Loan disburse API called for:", id)

    const adminClient = createAdminClient()

    let authUser: { organizationId: string; fullName: string; email: string; role: string } | null = null

    // Try staff session first
    const staffSession = await getStaffSession()
    if (staffSession) {
      console.log("[v0] Authenticated via staff session:", staffSession.email)
      if (staffSession.role !== "loan_officer" && staffSession.role !== "admin") {
        return NextResponse.json({ error: "Unauthorized - Insufficient permissions" }, { status: 403 })
      }
      authUser = {
        organizationId: staffSession.organizationId,
        fullName: staffSession.fullName,
        email: staffSession.email,
        role: staffSession.role,
      }
    }

    // Fallback to Supabase auth (cooperative admin)
    if (!authUser) {
      console.log("[v0] Checking Supabase auth for cooperative admin...")
      const supabase = await createClient()
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (user) {
        // Check if user is an organization admin
        const { data: orgAdmin } = await adminClient
          .from("organization_admins")
          .select("organization_id, full_name, email, role")
          .eq("user_id", user.id)
          .maybeSingle()

        if (orgAdmin) {
          console.log("[v0] Authenticated via cooperative admin:", orgAdmin.email)
          authUser = {
            organizationId: orgAdmin.organization_id,
            fullName: orgAdmin.full_name || user.email || "Admin",
            email: orgAdmin.email || user.email || "",
            role: orgAdmin.role || "admin",
          }
        }
      }
    }

    if (!authUser) {
      console.log("[v0] No valid authentication found")
      return NextResponse.json({ error: "Unauthorized - Please login" }, { status: 401 })
    }

    // Get loan details with member info and Paystack account
    const { data: loan, error: loanError } = await adminClient
      .from("loans")
      .select("*, members(id, full_name, email, phone, virtual_account_number), loan_types(code), paystack_account_number, paystack_account_name, paystack_bank_name")
      .eq("id", id)
      .single()
    
    console.log("[v0] Loan fetched:", {
      id: loan?.id,
      status: loan?.status,
      paystackAccount: loan?.paystack_account_number || "N/A",
      amount: loan?.loan_amount,
    })

    if (loanError || !loan) {
      console.error("[v0] Loan not found:", { id, error: loanError })
      return NextResponse.json({ error: "Loan not found" }, { status: 404 })
    }

    if (loan.organization_id !== authUser.organizationId) {
      return NextResponse.json({ error: "Unauthorized - Loan belongs to different organization" }, { status: 403 })
    }

    if (loan.status !== "approved") {
      return NextResponse.json({ error: "Loan must be approved before disbursement" }, { status: 400 })
    }

    // Get cooperative wallet
    const { data: coopWallet } = await adminClient
      .from("cooperative_wallets")
      .select("*")
      .eq("organization_id", loan.organization_id)
      .single()

    if (!coopWallet || coopWallet.balance < loan.loan_amount) {
      return NextResponse.json({ error: "Insufficient cooperative wallet balance" }, { status: 400 })
    }

    // Get or create member wallet
    let { data: memberWallet } = await adminClient
      .from("member_wallets")
      .select("*")
      .eq("member_id", loan.member_id)
      .single()

    if (!memberWallet) {
      const { data: newWallet, error: createError } = await adminClient
        .from("member_wallets")
        .insert({
          member_id: loan.member_id,
          organization_id: loan.organization_id,
          balance: 0,
          total_deposits: 0,
          total_withdrawals: 0,
        })
        .select()
        .single()

      if (createError) {
        console.error("[v0] Failed to create member wallet:", createError)
        return NextResponse.json({ error: "Failed to create member wallet" }, { status: 500 })
      }
      memberWallet = newWallet
    }

    const coopBalanceBefore = coopWallet.balance
    const memberBalanceBefore = memberWallet.balance

    // Deduct from cooperative wallet
    const { error: coopUpdateError } = await adminClient
      .from("cooperative_wallets")
      .update({
        balance: coopWallet.balance - loan.loan_amount,
        total_loans_disbursed: (coopWallet.total_loans_disbursed || 0) + loan.loan_amount,
        updated_at: new Date().toISOString(),
      })
      .eq("id", coopWallet.id)

    if (coopUpdateError) {
      console.error("[v0] Failed to update cooperative wallet:", coopUpdateError)
      return NextResponse.json({ error: "Failed to update cooperative wallet" }, { status: 500 })
    }

    // Credit member wallet
    const { error: memberUpdateError } = await adminClient
      .from("member_wallets")
      .update({
        balance: memberWallet.balance + loan.loan_amount,
        total_deposits: (memberWallet.total_deposits || 0) + loan.loan_amount,
        updated_at: new Date().toISOString(),
      })
      .eq("id", memberWallet.id)

    if (memberUpdateError) {
      // Rollback cooperative wallet
      await adminClient
        .from("cooperative_wallets")
        .update({
          balance: coopWallet.balance,
          total_loans_disbursed: coopWallet.total_loans_disbursed,
        })
        .eq("id", coopWallet.id)
      console.error("[v0] Failed to update member wallet:", memberUpdateError)
      return NextResponse.json({ error: "Failed to update member wallet" }, { status: 500 })
    }

    // Calculate due date and total amount
    const dueDate = new Date()
    dueDate.setMonth(dueDate.getMonth() + loan.duration_months)

    const totalInterest = (loan.loan_amount * (loan.interest_rate || 0) * loan.duration_months) / 1200
    const totalAmount = loan.loan_amount + totalInterest
    const monthlyPayment = totalAmount / loan.duration_months

    // Update loan status to disbursed
    const { error: loanUpdateError } = await adminClient
      .from("loans")
      .update({
        status: "disbursed",
        disbursed_at: new Date().toISOString(),
        disbursement_date: new Date().toISOString(),
        due_date: dueDate.toISOString(),
        balance: totalAmount,
        total_amount: totalAmount,
        monthly_payment: monthlyPayment,
        amount_paid: 0,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)

    if (loanUpdateError) {
      console.error("[v0] Failed to update loan status:", loanUpdateError)
      return NextResponse.json({ error: "Failed to update loan status" }, { status: 500 })
    }

    // Cooperative wallet debit transaction
    await adminClient.from("transactions").insert({
      organization_id: loan.organization_id,
      wallet_id: coopWallet.id,
      loan_id: loan.id,
      transaction_type: "loan_disbursement",
      amount: loan.loan_amount,
      balance_before: coopBalanceBefore,
      balance_after: coopBalanceBefore - loan.loan_amount,
      description: `Loan disbursement to ${(loan.members as any)?.full_name || "member"}`,
      status: "completed",
    })

    // Member wallet credit transaction
    const disbursementAccount = loan.paystack_account_number 
      ? `Paystack DVA: ${loan.paystack_account_number}` 
      : "Member Wallet"
    
    await adminClient.from("transactions").insert({
      organization_id: loan.organization_id,
      member_id: loan.member_id,
      wallet_id: memberWallet.id,
      loan_id: loan.id,
      transaction_type: "loan_credit",
      amount: loan.loan_amount,
      balance_before: memberBalanceBefore,
      balance_after: memberBalanceBefore + loan.loan_amount,
      description: `Loan disbursement received - ${(loan.loan_types as any)?.code || "Loan"} (${disbursementAccount})`,
      status: "completed",
    })

    // Also record in wallet_transactions for member finance page tracking
    await adminClient.from("wallet_transactions").insert({
      member_id: loan.member_id,
      organization_id: loan.organization_id,
      transaction_type: "credit",
      amount: loan.loan_amount,
      balance_before: memberBalanceBefore,
      balance_after: memberBalanceBefore + loan.loan_amount,
      description: `Loan Disbursement - ${(loan.loan_types as any)?.code || "Loan"} #${loan.id.slice(0, 8)}`,
      reference: `LOAN-${loan.id.slice(0, 8)}`,
      source: "loan_disbursement",
      status: "completed",
    })

    await adminClient.from("staff_activity_logs").insert({
      organization_id: loan.organization_id,
      staff_name: authUser.fullName,
      staff_email: authUser.email,
      staff_role: authUser.role,
      action: "Loan Disbursed",
      action_category: "loan_management",
      target_type: "loan",
      target_id: loan.id,
      target_name: (loan.members as any)?.full_name,
      details: { loan_amount: loan.loan_amount, member_id: loan.member_id },
    })

    console.log("[v0] Loan disbursed successfully:", {
      loanId: id,
      amount: loan.loan_amount,
      memberId: loan.member_id,
    })

    return NextResponse.json({ success: true, message: "Loan disbursed successfully" })
  } catch (error) {
    console.error("[v0] Disburse Error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
