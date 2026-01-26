import { NextResponse } from "next/server"
import { SUBSCRIPTION_PLANS, type SubscriptionPlan } from "@/lib/utils/subscription"

export const dynamic = "force-dynamic"
export const revalidate = 0

// GET /api/subscription/plans - Fetch all available subscription plans
export async function GET() {
  try {
    // Transform SUBSCRIPTION_PLANS to an array format for easier consumption
    const plans = Object.entries(SUBSCRIPTION_PLANS).map(([key, plan]) => ({
      code: key as SubscriptionPlan,
      name: plan.name,
      tier: plan.tier,
      priceKobo: plan.priceKobo,
      priceNaira: plan.priceNaira,
      durationDays: plan.durationDays,
      durationMonths: plan.durationMonths,
      maxMembers: plan.maxMembers,
      maxAdmins: plan.maxAdmins,
      features: plan.features,
      savings: "savings" in plan ? plan.savings : null,
      isPopular: key === "standard_annual",
      billingCycle: key.includes("monthly") ? "monthly" : key === "trial" ? "trial" : "annual",
    }))

    // Group plans by tier for easier display
    const plansByTier = {
      trial: plans.filter((p) => p.tier === "trial"),
      basic: plans.filter((p) => p.tier === "basic"),
      standard: plans.filter((p) => p.tier === "standard"),
      premium: plans.filter((p) => p.tier === "premium"),
    }

    return NextResponse.json({
      success: true,
      plans,
      plansByTier,
      defaultPlan: "standard_annual",
      timestamp: new Date().toISOString(),
    }, {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
        "Pragma": "no-cache",
      },
    })
  } catch (error) {
    console.error("[v0] Error fetching subscription plans:", error)
    return NextResponse.json(
      { success: false, error: "Failed to fetch subscription plans" },
      { status: 500 }
    )
  }
}
