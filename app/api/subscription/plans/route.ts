import { currentPricing } from "@/lib/pricing-server";
import { priceKobo, type PaidPlan } from "@/lib/plan-prices";
import { NextResponse } from "next/server"
import { SUBSCRIPTION_PLANS, type SubscriptionPlan } from "@/lib/utils/subscription"

export const dynamic = "force-dynamic"
export const revalidate = 0

// GET /api/subscription/plans - Fetch all available subscription plans
export async function GET() {
  try {
    const {prices}=await currentPricing();
    const plans = Object.entries(SUBSCRIPTION_PLANS).map(([key, plan]) => ({
      code: key as SubscriptionPlan,
      name: plan.name,
      tier: plan.tier,
      priceKobo: priceKobo(prices,key as SubscriptionPlan),
      priceNaira: priceKobo(prices,key as SubscriptionPlan)/100,
      durationDays: plan.durationDays,
      durationMonths: plan.durationMonths,
      maxMembers: plan.maxMembers,
      maxAdmins: plan.maxAdmins,
      features: plan.features,
      savings: key.endsWith("_annual")?Math.max(0,prices[key.replace("_annual","_monthly") as PaidPlan]*12-prices[key as PaidPlan]):null,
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
