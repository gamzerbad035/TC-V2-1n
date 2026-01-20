import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

const SUBSCRIPTION_MONTHS = 12

export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Verify super admin
    const adminClient = createAdminClient()
    const { data: superAdmin } = await adminClient.from("super_admins").select("*").eq("user_id", user.id).single()

    if (!superAdmin) {
      return NextResponse.json({ error: "Unauthorized - Not a super admin" }, { status: 403 })
    }

    const body = await request.json()
    const { organizationId, paymentReference } = body

    if (!organizationId) {
      return NextResponse.json({ error: "Organization ID is required" }, { status: 400 })
    }

    // Get organization details
    const { data: org, error: orgError } = await adminClient
      .from("organizations")
      .select("*")
      .eq("id", organizationId)
      .single()

    if (orgError || !org) {
      return NextResponse.json({ error: "Organization not found" }, { status: 404 })
    }

    const subscriptionEndDate = new Date()
    subscriptionEndDate.setMonth(subscriptionEndDate.getMonth() + SUBSCRIPTION_MONTHS)

    // Update organization
    const { error: updateError } = await adminClient
      .from("organizations")
      .update({
        subscription_status: "active",
        status: "active",
        subscription_plan: "annual", // Always set to annual plan
        subscription_start_date: new Date().toISOString(),
        subscription_end_date: subscriptionEndDate.toISOString(),
        approved_at: new Date().toISOString(),
      })
      .eq("id", organizationId)

    if (updateError) {
      console.error("Error updating organization:", updateError)
      return NextResponse.json({ error: "Failed to activate subscription" }, { status: 500 })
    }

    // Create cooperative wallet if it doesn't exist
    const { data: existingWallet } = await adminClient
      .from("cooperative_wallets")
      .select("id")
      .eq("organization_id", organizationId)
      .single()

    if (!existingWallet) {
      await adminClient.from("cooperative_wallets").insert({
        organization_id: organizationId,
        balance: 0,
        total_deposits: 0,
        total_withdrawals: 0,
        total_loans_disbursed: 0,
        total_repayments_received: 0,
      })
    }

    // Log activity
    await adminClient.from("staff_activity_logs").insert({
      user_id: user.id,
      staff_name: superAdmin.full_name,
      staff_email: superAdmin.email,
      staff_role: "super_admin",
      action: "activate_subscription",
      action_category: "subscription",
      target_type: "organization",
      target_id: organizationId,
      target_name: org.name,
      details: {
        plan: "annual",
        amount: 3000000,
        months: SUBSCRIPTION_MONTHS,
        end_date: subscriptionEndDate.toISOString(),
        payment_reference: paymentReference || null,
      },
      is_platform_level: true,
    })

    return NextResponse.json({
      success: true,
      message: `Annual subscription activated until ${subscriptionEndDate.toLocaleDateString()}`,
      subscription_end_date: subscriptionEndDate.toISOString(),
    })
  } catch (error) {
    console.error("Error activating subscription:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
