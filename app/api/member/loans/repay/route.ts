import { cookies } from "next/headers"
import { type NextRequest, NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"

export async function POST(request: NextRequest) {
  try {
    const cookieStore = await cookies()
    const sessionCookie = cookieStore.get("member_session")

    if (!sessionCookie?.value) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 })
    }

    let session
    try {
      session = JSON.parse(sessionCookie.value)
    } catch {
      return NextResponse.json({ error: "Invalid session" }, { status: 401 })
    }

    const { amount, loanId } = await request.json()

    if (!amount || amount <= 0) {
      return NextResponse.json({ error: "Invalid amount" }, { status: 400 })
    }

    const supabase = await createClient()

    // Get member
    const { data: member } = await supabase.from("members").select("*").eq("id", session.memberId).single()

    if (!member) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 })
    }

    // Get wallet
    const { data: wallet } = await supabase.from("member_wallets").select("*").eq("member_id", member.id).single()

    if (!wallet || wallet.balance < amount) {
      return NextResponse.json({ error: "Insufficient balance" }, { status: 400 })
    }

    const balanceBefore = wallet.balance
    const balanceAfter = balanceBefore - amount

    // Create transaction
    await supabase.from("transactions").insert({
      member_id: member.id,
      organization_id: member.organization_id,
      wallet_id: wallet.id,
      transaction_type: "loan_repayment",
      amount: amount,
      balance_before: balanceBefore,
      balance_after: balanceAfter,
      status: "completed",
      payment_method: "wallet",
      loan_id: loanId || null,
      description: `Loan repayment of ₦${amount.toLocaleString()}`,
    })

    // Update wallet
    await supabase
      .from("member_wallets")
      .update({
        balance: balanceAfter,
        total_withdrawals: wallet.total_withdrawals + amount,
        updated_at: new Date().toISOString(),
      })
      .eq("id", wallet.id)

    // Update member account_balance
    await supabase.from("members").update({ account_balance: balanceAfter }).eq("id", member.id)

    // If loan specified, update loan balance
    if (loanId) {
      const { data: loan } = await supabase.from("loans").select("*").eq("id", loanId).single()

      if (loan) {
        const newLoanBalance = Math.max(0, (loan.balance || loan.amount) - amount)
        await supabase
          .from("loans")
          .update({
            balance: newLoanBalance,
            status: newLoanBalance <= 0 ? "paid" : loan.status,
            updated_at: new Date().toISOString(),
          })
          .eq("id", loanId)
      }
    }

    return NextResponse.json({
      success: true,
      wallet: { ...wallet, balance: balanceAfter },
      message: "Repayment successful",
    })
  } catch (error) {
    console.error("Loan repayment error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
