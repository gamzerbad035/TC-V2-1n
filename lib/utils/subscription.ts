// Subscription plan types - must match database constraint
export type SubscriptionPlan = "trial" | "monthly" | "3_months" | "6_months" | "annual" | "1_year"

export type SubscriptionStatus = 
  | "trial" 
  | "active" 
  | "expired" 
  | "paused" 
  | "suspended" 
  | "pending_payment" 
  | "cancelled"

// Subscription pricing in Kobo (Nigerian currency)
export const SUBSCRIPTION_PLANS = {
  trial: {
    code: "trial",
    name: "Free Trial",
    priceKobo: 0,
    priceNaira: 0,
    durationDays: 14,
    durationMonths: 0,
  },
  monthly: {
    code: "monthly",
    name: "Monthly",
    priceKobo: 25000000, // N250,000
    priceNaira: 250000,
    durationDays: 30,
    durationMonths: 1,
  },
  "3_months": {
    code: "3_months",
    name: "3 Months",
    priceKobo: 75000000, // N750,000
    priceNaira: 750000,
    durationDays: 90,
    durationMonths: 3,
  },
  "6_months": {
    code: "6_months",
    name: "6 Months",
    priceKobo: 150000000, // N1,500,000
    priceNaira: 1500000,
    durationDays: 180,
    durationMonths: 6,
  },
  annual: {
    code: "annual",
    name: "Annual Subscription",
    priceKobo: 300000000, // N3,000,000
    priceNaira: 3000000,
    durationDays: 365,
    durationMonths: 12,
  },
  "1_year": {
    code: "1_year",
    name: "1 Year",
    priceKobo: 300000000, // N3,000,000 (alias for annual)
    priceNaira: 3000000,
    durationDays: 365,
    durationMonths: 12,
  },
} as const

// Primary subscription plan for the system
export const PRIMARY_SUBSCRIPTION = SUBSCRIPTION_PLANS.annual

export function getSubscriptionDuration(plan: SubscriptionPlan): number {
  const planConfig = SUBSCRIPTION_PLANS[plan]
  return planConfig?.durationMonths || 12
}

export function getSubscriptionDurationDays(plan: SubscriptionPlan): number {
  const planConfig = SUBSCRIPTION_PLANS[plan]
  if (plan === "trial") return 14
  return planConfig?.durationDays || 365
}

export function calculateSubscriptionEndDate(startDate: Date, plan: SubscriptionPlan): Date {
  const endDate = new Date(startDate)
  
  if (plan === "trial") {
    endDate.setDate(endDate.getDate() + 14)
    return endDate
  }
  
  const months = getSubscriptionDuration(plan)
  endDate.setMonth(endDate.getMonth() + months)
  return endDate
}

export function isSubscriptionActive(endDate: string | Date): boolean {
  const end = typeof endDate === "string" ? new Date(endDate) : endDate
  return end > new Date()
}

export function isSubscriptionExpiringSoon(endDate: string | Date, daysThreshold: number = 30): boolean {
  const end = typeof endDate === "string" ? new Date(endDate) : endDate
  const thresholdDate = new Date()
  thresholdDate.setDate(thresholdDate.getDate() + daysThreshold)
  return end <= thresholdDate && end > new Date()
}

export function getSubscriptionPlanLabel(plan: SubscriptionPlan): string {
  return SUBSCRIPTION_PLANS[plan]?.name || "Unknown Plan"
}

export function getSubscriptionPlanPrice(plan: SubscriptionPlan): number {
  return SUBSCRIPTION_PLANS[plan]?.priceNaira || 0
}

export function formatSubscriptionPrice(plan: SubscriptionPlan): string {
  const price = getSubscriptionPlanPrice(plan)
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    minimumFractionDigits: 0,
  }).format(price)
}

export function getDaysUntilExpiry(endDate: string | Date): number {
  const end = typeof endDate === "string" ? new Date(endDate) : endDate
  const now = new Date()
  const diffTime = end.getTime() - now.getTime()
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24))
}

export function getStatusColor(status: string): string {
  switch (status) {
    case "active":
      return "text-green-600 bg-green-50"
    case "expired":
      return "text-red-600 bg-red-50"
    case "suspended":
      return "text-orange-600 bg-orange-50"
    case "inactive":
      return "text-gray-600 bg-gray-50"
    default:
      return "text-gray-600 bg-gray-50"
  }
}
