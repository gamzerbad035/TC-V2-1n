import { cookies } from "next/headers"
import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { verifyPaystackPayment } from "@/lib/paystack"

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

    const { reference } = await request.json()

    if (!reference) {
      return NextResponse.json({ error: "Reference is required" }, { status: 400 })
    }

    const supabase = createAdminClient()

    // Get member
    const { data: member, error: memberError } = await supabase
      .from("members")
      .select("*")
      .eq("id", session.memberDbId)
      .single()

    if (memberError || !member) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 })
    }

    // Get transaction
    const { data: transaction, error: txError } = await supabase
      .from("transactions")
      .select("*")
      .eq("paystack_reference", reference)
      .eq("member_id", member.id)
      .single()

    if (txError || !transaction) {
      return NextResponse.json({ error: "Transaction not found" }, { status: 404 })
    }

    // If already completed, return success
    if (transaction.status === "completed") {
      return NextResponse.json({
        success: true,
        amount: transaction.amount,
        message: "Payment already processed",
      })
    }

    // Get Paystack settings (global settings managed by super admin)
    const { data: paystackSettings } = await supabase
      .from("paystack_settings")
      .select("*")
      .is("organization_id", null)
      .maybeSingle()

    const secretKey = paystackSettings?.secret_key || process.env.PAYSTACK_SECRET_KEY

    if (!secretKey) {
      return NextResponse.json({ error: "Payment verification failed" }, { status: 400 })
    }

    // Verify with Paystack
    const verifyResponse = await verifyPaystackPayment(reference, secretKey)

    if (!verifyResponse.status || verifyResponse.data.status !== "success") {
      // Update transaction to failed
      await supabase.from("transactions").update({ status: "failed" }).eq("id", transaction.id)

      return NextResponse.json({ error: "Payment verification failed" }, { status: 400 })
    }

    const amountPaid = verifyResponse.data.amount / 100 // Convert from kobo

    // Get or create wallet
    let { data: wallet } = await supabase.from("member_wallets").select("*").eq("member_id", member.id).single()

    if (!wallet) {
      const { data: newWallet } = await supabase
        .from("member_wallets")
        .insert({
          member_id: member.id,
          organization_id: member.organization_id,
          balance: 0,
          total_deposits: 0,
          total_withdrawals: 0,
        })
        .select()
        .single()
      wallet = newWallet
    }

    const balanceBefore = wallet?.balance || 0
    const balanceAfter = balanceBefore + amountPaid

    // Update transaction to completed
    await supabase
      .from("transactions")
      .update({
        status: "completed",
        balance_before: balanceBefore,
        balance_after: balanceAfter,
        wallet_id: wallet?.id,
        updated_at: new Date().toISOString(),
      })
      .eq("id", transaction.id)

    // Update wallet balance
    await supabase
      .from("member_wallets")
      .update({
        balance: balanceAfter,
        total_deposits: (wallet?.total_deposits || 0) + amountPaid,
        updated_at: new Date().toISOString(),
      })
      .eq("id", wallet?.id)

    // Also update member's account_balance
    await supabase
      .from("members")
      .update({
        account_balance: balanceAfter,
      })
      .eq("id", member.id)

    return NextResponse.json({
      success: true,
      amount: amountPaid,
      balance: balanceAfter,
      message: "Deposit successful",
    })
  } catch (error) {
    console.error("Deposit verification error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
