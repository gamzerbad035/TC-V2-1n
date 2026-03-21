import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { getMemberSession } from "@/lib/member-auth"

export async function POST(request: NextRequest) {
  try {
    const session = await getMemberSession()

    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { reference } = await request.json()

    if (!reference) {
      return NextResponse.json({ error: "Payment reference required" }, { status: 400 })
    }

    const supabase = createAdminClient()

    // Get Paystack settings — try org-specific first, then global
    let paystackSettings = null

    const { data: coopSettings } = await supabase
      .from("paystack_settings")
      .select("*")
      .eq("organization_id", session.organizationId)
      .maybeSingle()

    if (coopSettings?.secret_key && (coopSettings?.is_active || coopSettings?.is_enabled)) {
      paystackSettings = coopSettings
    } else {
      const { data: globalSettings } = await supabase
        .from("paystack_settings")
        .select("*")
        .is("organization_id", null)
        .maybeSingle()
      // Use global settings regardless of flag as fallback
      paystackSettings = globalSettings
    }

    if (!paystackSettings?.secret_key) {
      return NextResponse.json({ error: "Payment not configured" }, { status: 400 })
    }

    // Check if this reference was already processed (reference_number is the correct column)
    const { data: existingTx } = await supabase
      .from("transactions")
      .select("id, status, amount")
      .eq("reference_number", reference)
      .eq("member_id", session.memberId)
      .maybeSingle()

    if (existingTx?.status === "completed") {
      return NextResponse.json({
        success: true,
        amount: existingTx.amount,
        message: "Payment already processed",
      })
    }

    // Verify with Paystack
    const verifyRes = await fetch(`https://api.paystack.co/transaction/verify/${reference}`, {
      headers: { Authorization: `Bearer ${paystackSettings.secret_key}` },
    })

    const verifyData = await verifyRes.json()

    if (!verifyData.status || verifyData.data?.status !== "success") {
      return NextResponse.json({ error: "Payment verification failed" }, { status: 400 })
    }

    const amount = verifyData.data.amount / 100 // Convert kobo → naira

    // Get or create wallet
    let { data: wallet } = await supabase
      .from("member_wallets")
      .select("*")
      .eq("member_id", session.memberId)
      .maybeSingle()

    if (!wallet) {
      const { data: newWallet } = await supabase
        .from("member_wallets")
        .insert({
          member_id: session.memberId,
          organization_id: session.organizationId,
          balance: 0,
          total_deposits: 0,
          total_withdrawals: 0,
        })
        .select()
        .single()
      wallet = newWallet
    }

    const balanceBefore = Number(wallet?.balance || 0)
    const balanceAfter = balanceBefore + amount

    if (existingTx) {
      // Update the existing pending transaction to completed
      await supabase
        .from("transactions")
        .update({
          status: "completed",
          balance_before: balanceBefore,
          balance_after: balanceAfter,
          wallet_id: wallet?.id,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existingTx.id)
    } else {
      // Create a new transaction record (payment initialized outside our flow)
      await supabase.from("transactions").insert({
        member_id: session.memberId,
        organization_id: session.organizationId,
        wallet_id: wallet?.id,
        transaction_type: "deposit",
        amount,
        balance_before: balanceBefore,
        balance_after: balanceAfter,
        status: "completed",
        payment_method: "paystack",
        reference_number: reference,
        description: "Wallet deposit via Paystack",
      })
    }

    // Update wallet balance, total deposits, and last_deposit_date
    await supabase
      .from("member_wallets")
      .update({
        balance: balanceAfter,
        total_deposits: (Number(wallet?.total_deposits) || 0) + amount,
        last_deposit_date: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", wallet?.id)

    // Sync account_balance on the members record
    await supabase
      .from("members")
      .update({ account_balance: balanceAfter })
      .eq("id", session.memberId)

    return NextResponse.json({ success: true, amount, balance: balanceAfter })
  } catch (error) {
    console.error("[v0] Verify deposit error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
