import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"

export async function POST(request: Request) {
  try {
    const { reference, organizationId, amount, adminId, adminName } = await request.json()

    if (!reference || !organizationId || !amount) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    }

    const adminClient = createAdminClient()

    // Get Paystack settings
    const { data: settings } = await adminClient
      .from("paystack_settings")
      .select("secret_key")
      .eq("organization_id", organizationId)
      .single()

    if (!settings?.secret_key) {
      return NextResponse.json({ error: "Paystack not configured" }, { status: 400 })
    }

    // Verify payment with Paystack API
    const verifyResponse = await fetch(`https://api.paystack.co/transaction/verify/${reference}`, {
      headers: {
        Authorization: `Bearer ${settings.secret_key}`,
      },
    })

    const verifyData = await verifyResponse.json()

    if (!verifyData.status || verifyData.data.status !== "success") {
      return NextResponse.json({ error: "Payment verification failed" }, { status: 400 })
    }

    // Verify amount matches (Paystack returns in kobo)
    const paidAmountNaira = verifyData.data.amount / 100
    if (Math.abs(paidAmountNaira - amount) > 1) {
      return NextResponse.json({ error: "Amount mismatch" }, { status: 400 })
    }

    // Check if this reference has already been processed
    const { data: existingTx } = await adminClient
      .from("transactions")
      .select("id")
      .eq("paystack_reference", reference)
      .maybeSingle()

    if (existingTx) {
      return NextResponse.json({ error: "Transaction already processed" }, { status: 400 })
    }

    // Get current wallet
    const { data: wallet } = await adminClient
      .from("cooperative_wallets")
      .select("*")
      .eq("organization_id", organizationId)
      .single()

    if (!wallet) {
      return NextResponse.json({ error: "Wallet not found" }, { status: 404 })
    }

    const newBalance = Number(wallet.balance) + paidAmountNaira
    const newTotalDeposits = Number(wallet.total_deposits) + paidAmountNaira

    // Update wallet
    await adminClient
      .from("cooperative_wallets")
      .update({
        balance: newBalance,
        total_deposits: newTotalDeposits,
        updated_at: new Date().toISOString(),
      })
      .eq("id", wallet.id)

    // Record transaction
    await adminClient.from("transactions").insert({
      organization_id: organizationId,
      wallet_id: wallet.id,
      transaction_type: "cooperative_deposit",
      amount: paidAmountNaira,
      balance_before: wallet.balance,
      balance_after: newBalance,
      description: `Paystack deposit - ${reference}`,
      payment_method: "paystack",
      paystack_reference: reference,
      status: "completed",
      metadata: {
        deposit_type: "cooperative_funding",
        admin_id: adminId,
        admin_name: adminName,
        paystack_data: {
          reference: verifyData.data.reference,
          channel: verifyData.data.channel,
          paid_at: verifyData.data.paid_at,
        },
      },
    })

    return NextResponse.json({ success: true, newBalance })
  } catch (error) {
    console.error("Verify deposit error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
