import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { SUBSCRIPTION_PLANS, type SubscriptionPlan } from "@/lib/utils/subscription"

export async function POST(request: Request) {
  try {
    const supabase = await createClient()

    // Authenticate user
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await request.json()
    const { organizationId, newPlan } = body

    // Validate inputs
    if (!organizationId || !newPlan) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 })
    }

    // Validate plan exists
    if (!SUBSCRIPTION_PLANS[newPlan as SubscriptionPlan]) {
      return NextResponse.json({ error: "Invalid subscription plan" }, { status: 400 })
    }

    // Verify user is admin of this organization
    const { data: orgAdmin } = await supabase
      .from("organization_admins")
      .select("role")
      .eq("user_id", user.id)
      .eq("organization_id", organizationId)
      .single()

    if (!orgAdmin || orgAdmin.role !== "org_admin") {
      return NextResponse.json({ error: "Unauthorized: Admin access required" }, { status: 403 })
    }

    // Get current organization details
    const { data: organization } = await supabase
      .from("organizations")
      .select("subscription_plan, subscription_status")
      .eq("id", organizationId)
      .single()

    if (!organization) {
      return NextResponse.json({ error: "Organization not found" }, { status: 404 })
    }

    const planDetails = SUBSCRIPTION_PLANS[newPlan as SubscriptionPlan]

    // Record the subscription change request in the history
    const { error: historyError } = await supabase.from("subscription_change_history").insert({
      organization_id: organizationId,
      old_plan: organization.subscription_plan,
      new_plan: newPlan,
      change_type:
        organization.subscription_plan === newPlan
          ? "renewal"
          : getTierOrder(planDetails.tier) > getTierOrder(SUBSCRIPTION_PLANS[organization.subscription_plan as keyof typeof SUBSCRIPTION_PLANS].tier)
            ? "upgrade"
            : "downgrade",
      requested_by: user.id,
      status: "pending",
      amount: planDetails.priceNaira,
    })

    if (historyError) {
      console.error("[v0] Error recording subscription change:", historyError)
      // Continue even if history fails
    }

    // Update organization subscription plan (set to pending_payment)
    const { error: updateError } = await supabase
      .from("organizations")
      .update({
        subscription_plan: newPlan,
        subscription_status: "pending_payment",
        updated_at: new Date().toISOString(),
      })
      .eq("id", organizationId)

    if (updateError) {
      console.error("[v0] Error updating organization:", updateError)
      return NextResponse.json({ error: "Failed to update subscription" }, { status: 500 })
    }

    // TODO: Send email notification with payment instructions
    console.log("[v0] Subscription change requested:", {
      organizationId,
      oldPlan: organization.subscription_plan,
      newPlan,
      amount: planDetails.priceNaira,
    })

    return NextResponse.json({
      success: true,
      message: "Subscription change request submitted successfully",
      plan: newPlan,
      amount: planDetails.priceNaira,
    })
  } catch (error) {
    console.error("[v0] Subscription change error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

function getTierOrder(tier: string): number {
  const order: Record<string, number> = {
    trial: 0,
    basic: 1,
    standard: 2,
    premium: 3,
  }
  return order[tier] || 0
}

