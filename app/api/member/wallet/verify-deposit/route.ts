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

    const organizationId = session.organizationId || session.cooperativeId
    
    // Get Paystack settings — support both is_active and is_enabled column names
    let paystackSettings = null

    const { data: coopSettings } = await supabase
      .from("paystack_settings")
      .select("*")
      .eq("organization_id", organizationId)
      .maybeSingle()

    if (coopSettings?.secret_key && (coopSettings?.is_active || coopSettings?.is_enabled)) {
      paystackSettings = coopSettings
    } else {
      const { data: globalSettings } = await supabase
        .from("paystack_settings")
        .select("*")
        .is("organization_id", null)
        .maybeSingle()
      if (globalSettings?.secret_key && (globalSettings?.is_active || globalSettings?.is_enabled)) {
        paystackSettings = globalSettings
      } else {
        // Fallback: use any global settings with a key even if flag is off
        paystackSettings = globalSettings
      }
    }

    if (!paystackSettings?.secret_key) {
      return NextResponse.json({ error: "Payment not configured" }, { status: 400 })
    }

    // Verify with Paystack
    const verifyRes = await fetch(`https://api.paystack.co/transaction/verify/${reference}`, {
      headers: {
        Authorization: `Bearer ${paystackSettings.secret_key}`,
      },
    })

    const verifyData = await verifyRes.json()

    if (!verifyData.status || verifyData.data.status !== "success") {
      return NextResponse.json({ error: "Payment verification failed" }, { status: 400 })
    }

    const amount = verifyData.data.amount / 100 // Convert from kobo

    // Check if already processed using reference_number (correct column name)
    const { data: existing } = await supabase
      .from("transactions")
      .select("id")
      .or(`reference_number.eq.${reference},paystack_reference.eq.${reference}`)
      .eq("status", "completed")
      .maybeSingle()

    if (existing) {
      return NextResponse.json({ success: true, message: "Already processed" })
    }

    // Get wallet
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
          organization_id: organizationId,
          balance: 0,
          total_deposits: 0,
          total_withdrawals: 0,
        })
        .select()
        .single()
      wallet = newWallet
    }

    // Update wallet balance
    const newBalance = (wallet?.balance || 0) + amount
    const newTotalDeposits = (wallet?.total_deposits || 0) + amount

    // Update wallet balance with last_deposit_date for immediate sync
    await supabase
      .from("member_wallets")
      .update({
        balance: newBalance,
        total_deposits: newTotalDeposits,
        last_deposit_date: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", wallet?.id)

    // Create transaction record using reference_number (correct column)
    await supabase.from("transactions").insert({
      member_id: session.memberId,
      organization_id: organizationId,
      wallet_id: wallet?.id,
      transaction_type: "deposit",
      amount,
      balance_before: wallet?.balance || 0,
      balance_after: newBalance,
      status: "completed",
      payment_method: "paystack",
      reference_number: reference,
      description: "Wallet deposit via Paystack",
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Verify deposit error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
