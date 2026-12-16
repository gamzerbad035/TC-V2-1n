"use client"

import useSWR from "swr"
import { type SubscriptionPlan } from "@/lib/utils/subscription"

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
      refreshInterval: 60000,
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

