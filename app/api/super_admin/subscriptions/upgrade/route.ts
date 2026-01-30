import { createAdminClient } from "@/lib/supabase/server"
import { createClient } from "@/lib/supabase/server"
import { NextResponse } from "next/server"
import { SUBSCRIPTION_PLANS, type SubscriptionPlan, calculateSubscriptionEndDate } from "@/lib/utils/subscription"

export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const adminClient = createAdminClient()

    // Verify super admin
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { data: superAdmin } = await supabase
      .from("super_admins")
      .select("*")
      .eq("user_id", user.id)
      .single()

    if (!superAdmin) {
      return NextResponse.json({ error: "Super admin access required" }, { status: 403 })
    }

    const body = await request.json()
    const { 
      organizationId, 
      newPlan, 
      paymentReference, 
      paymentMethod,
      notes,
      extendFromCurrent = true // If true, add to existing end date; if false, start fresh
    } = body

    if (!organizationId || !newPlan) {
      return NextResponse.json({ error: "Organization ID and new plan are required" }, { status: 400 })
    }

    // Validate plan exists
    if (!SUBSCRIPTION_PLANS[newPlan as SubscriptionPlan]) {
      return NextResponse.json({ error: "Invalid subscription plan" }, { status: 400 })
    }

    // Get current organization details
    const { data: organization, error: orgError } = await adminClient
      .from("organizations")
      .select("*")
      .eq("id", organizationId)
      .single()

    if (orgError || !organization) {
      return NextResponse.json({ error: "Organization not found" }, { status: 404 })
    }

    const oldPlan = organization.subscription_plan
    const newPlanDetails = SUBSCRIPTION_PLANS[newPlan as SubscriptionPlan]
    const oldPlanDetails = SUBSCRIPTION_PLANS[oldPlan as SubscriptionPlan] || SUBSCRIPTION_PLANS.trial

    // Calculate new subscription dates
    let startDate: Date
    let endDate: Date

    if (extendFromCurrent && organization.subscription_end_date && new Date(organization.subscription_end_date) > new Date()) {
      // Extend from current end date
      startDate = new Date(organization.subscription_end_date)
      endDate = calculateSubscriptionEndDate(startDate, newPlan as SubscriptionPlan)
    } else {
      // Start fresh from today
      startDate = new Date()
      endDate = calculateSubscriptionEndDate(startDate, newPlan as SubscriptionPlan)
    }

    // Determine change type
    const getTierOrder = (tier: string): number => {
      const order: Record<string, number> = { trial: 0, basic: 1, standard: 2, premium: 3 }
      return order[tier] || 0
    }

    let changeType: "upgrade" | "downgrade" | "renewal" | "extension"
    if (oldPlan === newPlan) {
      changeType = extendFromCurrent ? "extension" : "renewal"
    } else if (getTierOrder(newPlanDetails.tier) > getTierOrder(oldPlanDetails.tier)) {
      changeType = "upgrade"
    } else {
      changeType = "downgrade"
    }

    // Record subscription change history
    const { error: historyError } = await adminClient
      .from("subscription_change_history")
      .insert({
        organization_id: organizationId,
        old_plan: oldPlan,
        new_plan: newPlan,
        change_type: changeType,
        requested_by: user.id,
        approved_by: user.id,
        status: "completed",
        amount: newPlanDetails.priceNaira,
        payment_reference: paymentReference || null,
        payment_method: paymentMethod || "manual",
        notes: notes || `${changeType.charAt(0).toUpperCase() + changeType.slice(1)} by Super Admin`,
        old_end_date: organization.subscription_end_date,
        new_end_date: endDate.toISOString(),
        processed_at: new Date().toISOString(),
      })

    if (historyError) {
      console.error("History recording error:", historyError)
      // Continue even if history fails
    }

    // Update organization subscription
    const { error: updateError } = await adminClient
      .from("organizations")
      .update({
        subscription_plan: newPlan,
        subscription_status: "active",
        subscription_start_date: organization.subscription_status !== "active" ? new Date().toISOString() : organization.subscription_start_date,
        subscription_end_date: endDate.toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", organizationId)

    if (updateError) {
      console.error("Organization update error:", updateError)
      return NextResponse.json({ error: "Failed to update subscription" }, { status: 500 })
    }

    // Calculate price difference for prorated upgrades (informational)
    const priceDifference = newPlanDetails.priceNaira - oldPlanDetails.priceNaira

    return NextResponse.json({
      success: true,
      message: `Subscription ${changeType}d successfully`,
      details: {
        organization: organization.name,
        cooperativeId: organization.cooperative_id,
        changeType,
        oldPlan: oldPlanDetails.name,
        newPlan: newPlanDetails.name,
        oldPrice: oldPlanDetails.priceNaira,
        newPrice: newPlanDetails.priceNaira,
        priceDifference,
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
        durationMonths: newPlanDetails.durationMonths,
      },
    })
  } catch (error) {
    console.error("Subscription upgrade error:", error)
    return NextResponse.json({ error: "An unexpected error occurred" }, { status: 500 })
  }
}

// GET endpoint to calculate upgrade options
export async function GET(request: Request) {
  try {
    const supabase = await createClient()
    const { searchParams } = new URL(request.url)
    const organizationId = searchParams.get("organizationId")

    // Verify super admin
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { data: superAdmin } = await supabase
      .from("super_admins")
      .select("*")
      .eq("user_id", user.id)
      .single()

    if (!superAdmin) {
      return NextResponse.json({ error: "Super admin access required" }, { status: 403 })
    }

    if (!organizationId) {
      return NextResponse.json({ error: "Organization ID is required" }, { status: 400 })
    }

    const adminClient = createAdminClient()

    // Get current organization details
    const { data: organization, error: orgError } = await adminClient
      .from("organizations")
      .select("*")
      .eq("id", organizationId)
      .single()

    if (orgError || !organization) {
      return NextResponse.json({ error: "Organization not found" }, { status: 404 })
    }

    const currentPlan = organization.subscription_plan as SubscriptionPlan
    const currentPlanDetails = SUBSCRIPTION_PLANS[currentPlan] || SUBSCRIPTION_PLANS.trial

    // Calculate days remaining
    const endDate = organization.subscription_end_date ? new Date(organization.subscription_end_date) : new Date()
    const daysRemaining = Math.max(0, Math.ceil((endDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24)))

    // Calculate available upgrades with pricing
    const getTierOrder = (tier: string): number => {
      const order: Record<string, number> = { trial: 0, basic: 1, standard: 2, premium: 3 }
      return order[tier] || 0
    }

    const upgradeOptions = Object.entries(SUBSCRIPTION_PLANS).map(([planCode, planDetails]) => {
      const isCurrentPlan = planCode === currentPlan
      const isUpgrade = getTierOrder(planDetails.tier) > getTierOrder(currentPlanDetails.tier)
      const isDowngrade = getTierOrder(planDetails.tier) < getTierOrder(currentPlanDetails.tier)
      const isSameTier = planDetails.tier === currentPlanDetails.tier && !isCurrentPlan

      // Calculate prorated cost for upgrades
      let proratedCost = 0
      if (isUpgrade && daysRemaining > 0 && currentPlanDetails.durationDays > 0) {
        const dailyRateCurrent = currentPlanDetails.priceNaira / currentPlanDetails.durationDays
        const unusedValue = dailyRateCurrent * daysRemaining
        proratedCost = Math.max(0, planDetails.priceNaira - unusedValue)
      } else {
        proratedCost = planDetails.priceNaira
      }

      return {
        code: planCode,
        name: planDetails.name,
        tier: planDetails.tier,
        price: planDetails.priceNaira,
        proratedPrice: Math.round(proratedCost),
        durationMonths: planDetails.durationMonths,
        durationDays: planDetails.durationDays,
        maxMembers: planDetails.maxMembers,
        maxAdmins: planDetails.maxAdmins,
        features: planDetails.features,
        isCurrentPlan,
        isUpgrade,
        isDowngrade,
        isSameTier,
        recommended: planCode === "standard_annual" && !isCurrentPlan,
      }
    })

    return NextResponse.json({
      success: true,
      organization: {
        id: organization.id,
        name: organization.name,
        cooperativeId: organization.cooperative_id,
        currentPlan: currentPlanDetails.name,
        currentPlanCode: currentPlan,
        subscriptionStatus: organization.subscription_status,
        subscriptionEndDate: organization.subscription_end_date,
        daysRemaining,
      },
      upgradeOptions,
    })
  } catch (error) {
    console.error("Get upgrade options error:", error)
    return NextResponse.json({ error: "An unexpected error occurred" }, { status: 500 })
  }
}
