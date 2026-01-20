import { createAdminClient } from "@/lib/supabase/admin"
import { NextResponse } from "next/server"
import crypto from "crypto"

export async function POST(request: Request) {
  try {
    const body = await request.text()
    const signature = request.headers.get("x-paystack-signature")
    const paystackSecretKey = process.env.PAYSTACK_SECRET_KEY

    // Verify webhook signature
    if (paystackSecretKey && signature) {
      const hash = crypto.createHmac("sha512", paystackSecretKey).update(body).digest("hex")

      if (hash !== signature) {
        console.error("Invalid Paystack webhook signature")
        return NextResponse.json({ error: "Invalid signature" }, { status: 401 })
      }
    }

    const event = JSON.parse(body)
    console.log("[Paystack Webhook] Event received:", event.event)

    if (event.event === "charge.success") {
      const { data } = event
      const metadata = data.metadata || {}
      const organizationId = metadata.organization_id

      if (organizationId) {
        const supabase = createAdminClient()

        const subscriptionStartDate = new Date()
        const subscriptionEndDate = new Date()
        subscriptionEndDate.setFullYear(subscriptionEndDate.getFullYear() + 1)

        // Update organization subscription
        await supabase
          .from("organizations")
          .update({
            subscription_status: "active",
            subscription_plan: "annual",
            subscription_start_date: subscriptionStartDate.toISOString(),
            subscription_end_date: subscriptionEndDate.toISOString(),
          })
          .eq("id", organizationId)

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

        console.log(`[Paystack Webhook] Annual subscription activated for org: ${organizationId}`)
      }
    }

    return NextResponse.json({ received: true })
  } catch (error) {
    console.error("Paystack webhook error:", error)
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 })
  }
}
