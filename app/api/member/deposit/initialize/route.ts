import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { getMemberSession } from "@/lib/member-auth"
import { generatePaystackReference, initializePaystackPayment } from "@/lib/paystack"

export async function POST(request: NextRequest) {
  try {
    const session = await getMemberSession()

    if (!session) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 })
    }

    const { amount } = await request.json()

    if (!amount || amount < 100) {
      return NextResponse.json({ error: "Minimum deposit is ₦100" }, { status: 400 })
    }

    const supabase = createAdminClient()

    // Get member with organization using the correct session field
    const { data: member, error: memberError } = await supabase
      .from("members")
      .select("*, organizations(*)")
      .eq("id", session.memberId)
      .single()

    if (memberError || !member) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 })
    }

    const adminClient = createAdminClient()

    // Try cooperative-specific Paystack settings first, fallback to global
    let paystackSettings = null

    const { data: coopSettings } = await adminClient
      .from("paystack_settings")
      .select("*")
      .eq("organization_id", member.organization_id)
      .maybeSingle()

    if (coopSettings?.secret_key && (coopSettings?.is_active || coopSettings?.is_enabled)) {
      paystackSettings = coopSettings
    } else {
      const { data: globalSettings } = await adminClient
        .from("paystack_settings")
        .select("*")
        .is("organization_id", null)
        .maybeSingle()
      paystackSettings = globalSettings
    }

    // Check if Paystack is enabled and has keys
    const paystackActive = paystackSettings?.is_active || paystackSettings?.is_enabled
    if (!paystackActive || !paystackSettings?.secret_key) {
      return NextResponse.json(
        { error: "Payment is not configured. Please contact the system administrator." },
        { status: 400 },
      )
    }

    const secretKey = paystackSettings.secret_key

    const reference = generatePaystackReference()
    const amountInKobo = Math.round(amount * 100)

    // Create pending transaction
    const { data: transaction, error: txError } = await supabase
      .from("transactions")
      .insert({
        member_id: member.id,
        organization_id: member.organization_id,
        transaction_type: "deposit",
        amount: amount,
        status: "pending",
        payment_method: "paystack",
        paystack_reference: reference,
        description: `Wallet deposit of ₦${amount.toLocaleString()}`,
      })
      .select()
      .single()

    if (txError) {
      console.error("Transaction creation error:", txError)
      return NextResponse.json({ error: "Failed to create transaction" }, { status: 500 })
    }

    // Get callback URL — points to the API verify endpoint
    const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || request.headers.get("origin") || "http://localhost:3000"
    const callbackUrl = `${baseUrl}/api/member/wallet/verify-deposit`

    // Initialize Paystack payment
    const paystackResponse = await initializePaystackPayment({
      email: member.email,
      amount: amountInKobo,
      reference,
      callbackUrl,
      metadata: {
        member_id: member.id,
        organization_id: member.organization_id,
        transaction_id: transaction.id,
        transaction_type: "deposit",
        member_name: member.full_name,
      },
      secretKey,
    })

    if (!paystackResponse.status) {
      // Update transaction to failed
      await supabase.from("transactions").update({ status: "failed" }).eq("id", transaction.id)

      return NextResponse.json({ error: paystackResponse.message || "Failed to initialize payment" }, { status: 400 })
    }

    return NextResponse.json({
      authorization_url: paystackResponse.data.authorization_url,
      reference: paystackResponse.data.reference,
    })
  } catch (error) {
    console.error("Deposit initialization error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
