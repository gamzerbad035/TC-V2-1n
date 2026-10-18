"use client"

import useSWR from "swr"
import { SUBSCRIPTION_PLANS, type SubscriptionPlan } from "@/lib/utils/subscription"

interface PlanData {
  code: SubscriptionPlan
  name: string
  tier: string
  priceKobo: number
  priceNaira: number
  durationDays: number
  durationMonths: number
  maxMembers: number | null
  maxAdmins: number | null
  features: string[]
  savings: number | null
  isPopular: boolean
  billingCycle: "monthly" | "annual" | "trial"
}

interface PlansResponse {
  success: boolean
  plans: PlanData[]
  plansByTier: {
    trial: PlanData[]
    basic: PlanData[]
    standard: PlanData[]
    premium: PlanData[]
  }
  defaultPlan: SubscriptionPlan
  timestamp: string
}

const fetcher = async (url: string): Promise<PlansResponse> => {
  const res = await fetch(url, {
    cache: "no-store",
    headers: {
      "Cache-Control": "no-cache",
    },
  })
  if (!res.ok) {
    throw new Error("Failed to fetch plans")
  }
  return res.json()
}

export function usePlans() {
  const { data, error, isLoading, mutate } = useSWR<PlansResponse>(
    "/api/subscription/plans",
    fetcher,
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: true,
      dedupingInterval: 60000, // 1 minute
      fallbackData: {
        success: true,
        plans: Object.entries(SUBSCRIPTION_PLANS).map(([key, plan]) => ({
          code: key as SubscriptionPlan,
          name: plan.name,
          tier: plan.tier,
          priceKobo: plan.priceKobo,
          priceNaira: plan.priceNaira,
          durationDays: plan.durationDays,
          durationMonths: plan.durationMonths,
          maxMembers: plan.maxMembers,
          maxAdmins: plan.maxAdmins,
          features: [...plan.features],
          savings: "savings" in plan ? plan.savings : null,
          isPopular: key === "standard_annual",
          billingCycle: key.includes("monthly") ? "monthly" as const : key === "trial" ? "trial" as const : "annual" as const,
        })),
        plansByTier: {
          trial: [],
          basic: [],
          standard: [],
          premium: [],
        },
        defaultPlan: "standard_annual",
        timestamp: new Date().toISOString(),
      },
    }
  )

  return {
    plans: data?.plans ?? [],
    plansByTier: data?.plansByTier,
    defaultPlan: data?.defaultPlan ?? "standard_annual",
    isLoading,
    isError: !!error,
    refresh: mutate,
  }
}

// Helper function to get plan details by code
export function getPlanByCode(code: SubscriptionPlan): PlanData | undefined {
  const plan = SUBSCRIPTION_PLANS[code]
  if (!plan) return undefined
  
  return {
    code,
    name: plan.name,
    tier: plan.tier,
    priceKobo: plan.priceKobo,
    priceNaira: plan.priceNaira,
    durationDays: plan.durationDays,
    durationMonths: plan.durationMonths,
    maxMembers: plan.maxMembers,
    maxAdmins: plan.maxAdmins,
    features: [...plan.features],
    savings: "savings" in plan ? plan.savings : null,
    isPopular: code === "standard_annual",
    billingCycle: code.includes("monthly") ? "monthly" : code === "trial" ? "trial" : "annual",
  }
}

// Helper to format price
export function formatPlanPrice(priceNaira: number): string {
  if (priceNaira === 0) return "Free"
  return `₦${priceNaira.toLocaleString()}`
}

// Helper to get billing period label
export function getBillingPeriodLabel(code: SubscriptionPlan): string {
  if (code === "trial") return "7 days"
  if (code.includes("monthly")) return "per month"
  return "per year"
}

