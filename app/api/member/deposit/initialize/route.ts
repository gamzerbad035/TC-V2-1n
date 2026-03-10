import { cookies } from "next/headers"
import { type NextRequest, NextResponse } from "next/server"
import { createClient, createAdminClient } from "@/lib/supabase/server"
import { generatePaystackReference, initializePaystackPayment } from "@/lib/paystack"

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

    const { amount } = await request.json()

    if (!amount || amount < 100) {
      return NextResponse.json({ error: "Minimum deposit is ₦100" }, { status: 400 })
    }

    const supabase = await createClient()

    // Get member with organization
    const { data: member, error: memberError } = await supabase
      .from("members")
      .select("*, organizations(*)")
      .eq("id", session.memberDbId)
      .single()

    if (memberError || !member) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 })
    }

    const adminClient = createAdminClient()
    const { data: paystackSettings } = await adminClient
      .from("paystack_settings")
      .select("*")
      .is("organization_id", null)
      .maybeSingle()

    // Check if Paystack is enabled and has keys (support both is_active and is_enabled column names)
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

    // Get callback URL
    const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || request.headers.get("origin") || "http://localhost:3000"
    const callbackUrl = `${baseUrl}/member/wallet/deposit/verify`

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
