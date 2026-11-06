import { cooperativePortalUrl } from "@/lib/cooperative-portal-url";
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

    const adminClient = createAdminClient()
    const organizationId = session.organizationId || session.cooperativeId

    // Get member using session.memberId (the correct JWT field)
    const { data: member, error: memberError } = await adminClient
      .from("members")
      .select("*, organizations(*)")
      .eq("id", session.memberId)
      .single()

    if (memberError || !member) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 })
    }

    // Try org-specific Paystack settings first, then fall back to global
    let paystackSettings = null

    const { data: orgSettings } = await adminClient
      .from("paystack_settings")
      .select("*")
      .eq("organization_id", organizationId)
      .maybeSingle()

    if (orgSettings?.secret_key && (orgSettings?.is_active || orgSettings?.is_enabled)) {
      paystackSettings = orgSettings
    } else {
      const { data: globalSettings } = await adminClient
        .from("paystack_settings")
        .select("*")
        .is("organization_id", null)
        .maybeSingle()
      if (globalSettings?.secret_key && (globalSettings?.is_active || globalSettings?.is_enabled)) {
        paystackSettings = globalSettings
      }
    }

    if (!paystackSettings?.secret_key) {
      return NextResponse.json(
        { error: "Payment is not configured. Please contact the system administrator." },
        { status: 400 },
      )
    }

    const reference = generatePaystackReference()
    const amountInKobo = Math.round(amount * 100)

    // Create pending transaction record using admin client to avoid RLS issues
    const { data: transaction, error: txError } = await adminClient
      .from("transactions")
      .insert({
        member_id: member.id,
        organization_id: member.organization_id,
        transaction_type: "deposit",
        amount: amount,
        status: "pending",
        payment_method: "paystack",
        reference_number: reference,
        description: `Wallet deposit of ₦${Number(amount).toLocaleString()}`,
      })
      .select()
      .single()

    if (txError) {
      console.error("[v0] Transaction creation error:", txError)
      return NextResponse.json({ error: "Failed to create transaction" }, { status: 500 })
    }

    // Get callback URL
    const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || request.headers.get("origin") || "http://localhost:3000"
    const callbackUrl = await cooperativePortalUrl(member.organization_id,"/member/wallet/deposit/verify")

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
      secretKey: paystackSettings.secret_key,
    })

    if (!paystackResponse.status) {
      await adminClient.from("transactions").update({ status: "failed" }).eq("id", transaction.id)
      return NextResponse.json({ error: paystackResponse.message || "Failed to initialize payment" }, { status: 400 })
    }

    return NextResponse.json({
      authorization_url: paystackResponse.data.authorization_url,
      reference: paystackResponse.data.reference,
    })
  } catch (error) {
    console.error("[v0] Deposit initialization error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
