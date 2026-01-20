import { createAdminClient } from "@/lib/supabase/admin"
import { NextResponse } from "next/server"

const SUBSCRIPTION_MONTHS = 12

export async function POST(request: Request) {
  try {
    const { organizationId, reference } = await request.json()

    if (!organizationId) {
      return NextResponse.json({ error: "Organization ID required" }, { status: 400 })
    }

    const supabase = createAdminClient()

    // Get organization
    const { data: org, error: orgError } = await supabase
      .from("organizations")
      .select("*")
      .eq("id", organizationId)
      .single()

    if (orgError || !org) {
      return NextResponse.json({ error: "Organization not found" }, { status: 404 })
    }

    // If a Paystack reference is provided, verify with Paystack
    if (reference) {
      const paystackSecretKey = process.env.PAYSTACK_SECRET_KEY
      if (paystackSecretKey) {
        const verifyResponse = await fetch(`https://api.paystack.co/transaction/verify/${reference}`, {
          headers: {
            Authorization: `Bearer ${paystackSecretKey}`,
          },
        })

        const verifyData = await verifyResponse.json()

        if (!verifyData.status || verifyData.data?.status !== "success") {
          return NextResponse.json({ error: "Payment not verified" }, { status: 400 })
        }
      }
    }

    // Calculate new subscription dates - always 12 months (annual)
    const subscriptionStartDate = new Date()
    const subscriptionEndDate = new Date()
    subscriptionEndDate.setMonth(subscriptionEndDate.getMonth() + SUBSCRIPTION_MONTHS)

    // Update organization subscription status
    const { error: updateError } = await supabase
      .from("organizations")
      .update({
        subscription_status: "active",
        subscription_plan: "annual", // Always annual plan
        subscription_start_date: subscriptionStartDate.toISOString(),
        subscription_end_date: subscriptionEndDate.toISOString(),
      })
      .eq("id", organizationId)

    if (updateError) {
      console.error("Error updating subscription:", updateError)
      return NextResponse.json({ error: "Failed to update subscription" }, { status: 500 })
    }

    // Create cooperative wallet if it doesn't exist
    const { data: existingWallet } = await supabase
      .from("cooperative_wallets")
      .select("id")
      .eq("organization_id", organizationId)
      .single()

    if (!existingWallet) {
      await supabase.from("cooperative_wallets").insert({
        organization_id: organizationId,
        balance: 0,
        total_deposits: 0,
        total_withdrawals: 0,
        total_loans_disbursed: 0,
        total_repayments_received: 0,
      })
    }

    return NextResponse.json({
      success: true,
      message: "Annual subscription activated successfully",
    })
  } catch (error) {
    console.error("Verify payment error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
