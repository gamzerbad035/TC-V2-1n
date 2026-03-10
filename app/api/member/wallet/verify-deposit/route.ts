import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { getMemberSession } from "@/lib/member-auth"

async function processDeposit(reference: string, session: any) {
  const supabase = createAdminClient()

  // Get Paystack settings — try coop-specific first, then global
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
    paystackSettings = globalSettings
  }

  if (!paystackSettings?.secret_key) {
    throw new Error("Payment not configured")
  }

  // Verify with Paystack
  const verifyRes = await fetch(`https://api.paystack.co/transaction/verify/${reference}`, {
    headers: { Authorization: `Bearer ${paystackSettings.secret_key}` },
  })

  const verifyData = await verifyRes.json()

  if (!verifyData.status || verifyData.data?.status !== "success") {
    throw new Error("Payment verification failed")
  }

  const amount = verifyData.data.amount / 100 // kobo → naira

  // Idempotency check — skip if already processed
  const { data: existing } = await supabase
    .from("transactions")
    .select("id, status")
    .eq("paystack_reference", reference)
    .maybeSingle()

  if (existing?.status === "completed") {
    return { alreadyProcessed: true, amount }
  }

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

  const newBalance = Number(wallet!.balance) + amount
  const newTotalDeposits = Number(wallet!.total_deposits) + amount

  // Update wallet balance
  await supabase
    .from("member_wallets")
    .update({ balance: newBalance, total_deposits: newTotalDeposits, updated_at: new Date().toISOString() })
    .eq("id", wallet!.id)

  // Update or create transaction record
  if (existing) {
    await supabase
      .from("transactions")
      .update({
        status: "completed",
        wallet_id: wallet!.id,
        balance_before: wallet!.balance,
        balance_after: newBalance,
      })
      .eq("id", existing.id)
  } else {
    await supabase.from("transactions").insert({
      member_id: session.memberId,
      organization_id: session.organizationId,
      wallet_id: wallet!.id,
      transaction_type: "deposit",
      amount,
      balance_before: wallet!.balance,
      balance_after: newBalance,
      status: "completed",
      payment_method: "paystack",
      paystack_reference: reference,
      description: `Wallet deposit via Paystack — ₦${amount.toLocaleString()}`,
    })
  }

  return { alreadyProcessed: false, amount, newBalance }
}

/**
 * GET — Paystack redirect callback after payment
 * URL: /api/member/wallet/verify-deposit?reference=xxx&trxref=xxx
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const reference = searchParams.get("reference") || searchParams.get("trxref")
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || request.headers.get("origin") || "http://localhost:3000"

  if (!reference) {
    return NextResponse.redirect(`${baseUrl}/member/finance?deposit=failed&reason=no-reference`)
  }

  try {
    const session = await getMemberSession()

    if (!session) {
      return NextResponse.redirect(`${baseUrl}/member/login`)
    }

    const result = await processDeposit(reference, session)
    const status = result.alreadyProcessed ? "already-processed" : "success"
    return NextResponse.redirect(`${baseUrl}/member/finance?deposit=${status}&amount=${result.amount}`)
  } catch (error: any) {
    console.error("[v0] GET verify-deposit error:", error)
    return NextResponse.redirect(`${baseUrl}/member/finance?deposit=failed&reason=${encodeURIComponent(error.message)}`)
  }
}

/**
 * POST — Programmatic verification (called from other API routes)
 */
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

    const result = await processDeposit(reference, session)
    return NextResponse.json({ success: true, ...result })
  } catch (error: any) {
    console.error("[v0] POST verify-deposit error:", error)
    return NextResponse.json({ error: error.message || "Internal server error" }, { status: 500 })
  }
}
