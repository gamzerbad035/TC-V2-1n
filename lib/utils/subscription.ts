// Subscription plan types - must match database constraint
export type SubscriptionPlan =
  | "trial"
  | "basic_monthly"
  | "basic_annual"
  | "standard_monthly"
  | "standard_annual"
  | "premium_monthly"
  | "premium_annual";

export type SubscriptionStatus =
  | "trial"
  | "active"
  | "expired"
  | "paused"
  | "suspended"
  | "pending_payment"
  | "cancelled";

// Subscription pricing in Kobo (Nigerian currency)
export const SUBSCRIPTION_PLANS = {
  trial: {
    code: "trial",
    name: "Free Trial",
    tier: "trial",
    priceKobo: 0,
    priceNaira: 0,
    durationDays: 7,
    durationMonths: 0,
    maxMembers: 10,
    maxAdmins: 1,
    features: [
      "Up to 10 members",
      "One administrator",
      "Basic member management",
      "Basic savings tracking",
      "Basic loan tracking",
      "Email support",
    ],
  },
  basic_monthly: {
    code: "basic_monthly",
    name: "Basic - Monthly",
    tier: "basic",
    priceKobo: 3000000, // ₦30,000
    priceNaira: 30000,
    durationDays: 30,
    durationMonths: 1,
    maxMembers: 100,
    maxAdmins: 1,
    features: [
      "Up to 100 members",
      "Member registration & management",
      "Basic savings tracking",
      "Basic loan management",
      "Monthly financial summary",
      "1 admin user",
      "Email support",
    ],
  },
  basic_annual: {
    code: "basic_annual",
    name: "Basic - Annual",
    tier: "basic",
    priceKobo: 36000000, // ₦360,000
    priceNaira: 360000,
    durationDays: 365,
    durationMonths: 12,
    maxMembers: 100,
    maxAdmins: 1,
    features: [
      "Up to 100 members",
      "Member registration & management",
      "Basic savings tracking",
      "Basic loan management",
      "Monthly financial summary",
      "1 admin user",
      "Email support",
    ],
  },
  standard_monthly: {
    code: "standard_monthly",
    name: "Standard - Monthly",
    tier: "standard",
    priceKobo: 7000000, // ₦70,000
    priceNaira: 70000,
    durationDays: 30,
    durationMonths: 1,
    maxMembers: 500,
    maxAdmins: 5,
    features: [
      "Up to 500 members",
      "Everything in Basic, plus:",
      "Unlimited savings & loan products",
      "SMS notifications (500 SMS/month)",
      "Advanced reporting & analytics",
      "Member dashboard announcements",
      "Up to 5 admin users",
      "Role-based access",
      "Printable receipts & statements",
      "Priority email & phone support",
      "Data export (Excel, PDF)",
      "Loan guarantor management",
      "Contribution tracking",
    ],
  },
  standard_annual: {
    code: "standard_annual",
    name: "Standard - Annual",
    tier: "standard",
    priceKobo: 84000000, // ₦840,000 (Save ₦20,000)
    priceNaira: 840000,
    durationDays: 365,
    durationMonths: 12,
    maxMembers: 500,
    maxAdmins: 5,
    savings: 20000,
    features: [
      "Up to 500 members",
      "Everything in Basic, plus:",
      "Unlimited savings & loan products",
      "SMS notifications (500 SMS/month)",
      "Advanced reporting & analytics",
      "Member dashboard announcements",
      "Up to 5 admin users",
      "Role-based access",
      "Printable receipts & statements",
      "Priority email & phone support",
      "Data export (Excel, PDF)",
      "Loan guarantor management",
      "Contribution tracking",
    ],
  },
  premium_monthly: {
    code: "premium_monthly",
    name: "Premium - Monthly",
    tier: "premium",
    priceKobo: 10000000, // ₦100,000
    priceNaira: 100000,
    durationDays: 30,
    durationMonths: 1,
    maxMembers: null, // Unlimited
    maxAdmins: null, // Unlimited
    features: [
      "Unlimited members",
      "Everything in Standard, plus:",
      "Unlimited SMS notifications",
      "Unlimited admin users",
      "Multi-branch/chapter management",
      "Advanced audit trail",
      "Custom reports",
      "Regulatory compliance reports",
      "Dedicated account manager",
      "Priority phone & WhatsApp support",
      "Training sessions (virtual)",
      "API access for integrations",
      "Custom branding (logo, colors)",
      "Bank integration (where available)",
      "Annual data backup to USB/drive",
    ],
  },
  premium_annual: {
    code: "premium_annual",
    name: "Premium - Annual",
    tier: "premium",
    priceKobo: 120000000, // ₦1,200,000 (Save ₦50,000)
    priceNaira: 1200000,
    durationDays: 365,
    durationMonths: 12,
    maxMembers: null, // Unlimited
    maxAdmins: null, // Unlimited
    savings: 50000,
    features: [
      "Unlimited members",
      "Everything in Standard, plus:",
      "Unlimited SMS notifications",
      "Unlimited admin users",
      "Multi-branch/chapter management",
      "Advanced audit trail",
      "Custom reports",
      "Regulatory compliance reports",
      "Dedicated account manager",
      "Priority phone & WhatsApp support",
      "Training sessions (virtual)",
      "API access for integrations",
      "Custom branding (logo, colors)",
      "Bank integration (where available)",
      "Annual data backup to USB/drive",
    ],
  },
} as const;

// Primary subscription plan for the system
export const PRIMARY_SUBSCRIPTION = SUBSCRIPTION_PLANS.standard_annual;

export function getSubscriptionDuration(plan: SubscriptionPlan): number {
  const planConfig = SUBSCRIPTION_PLANS[plan];
  return planConfig?.durationMonths || 12;
}

export function getSubscriptionDurationDays(plan: SubscriptionPlan): number {
  const planConfig = SUBSCRIPTION_PLANS[plan];
  if (plan === "trial") return 7;
  return planConfig?.durationDays || 365;
}

export function calculateSubscriptionEndDate(
  startDate: Date,
  plan: SubscriptionPlan,
): Date {
  const endDate = new Date(startDate);

  if (plan === "trial") {
    endDate.setDate(endDate.getDate() + 7);
    return endDate;
  }

  const months = getSubscriptionDuration(plan);
  endDate.setMonth(endDate.getMonth() + months);
  return endDate;
}

export function isSubscriptionActive(endDate: string | Date): boolean {
  const end = typeof endDate === "string" ? new Date(endDate) : endDate;
  return end > new Date();
}

export function isSubscriptionExpiringSoon(
  endDate: string | Date,
  daysThreshold: number = 30,
): boolean {
  const end = typeof endDate === "string" ? new Date(endDate) : endDate;
  const thresholdDate = new Date();
  thresholdDate.setDate(thresholdDate.getDate() + daysThreshold);
  return end <= thresholdDate && end > new Date();
}

export function getSubscriptionPlanLabel(plan: SubscriptionPlan): string {
  return SUBSCRIPTION_PLANS[plan]?.name || "Unknown Plan";
}

export function getSubscriptionPlanPrice(plan: SubscriptionPlan): number {
  return SUBSCRIPTION_PLANS[plan]?.priceNaira || 0;
}

export function formatSubscriptionPrice(plan: SubscriptionPlan): string {
  const price = getSubscriptionPlanPrice(plan);
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    minimumFractionDigits: 0,
  }).format(price);
}

export function getDaysUntilExpiry(endDate: string | Date): number {
  const end = typeof endDate === "string" ? new Date(endDate) : endDate;
  const now = new Date();
  const diffTime = end.getTime() - now.getTime();
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
}

export function getStatusColor(status: string): string {
  switch (status) {
    case "active":
      return "text-green-600 bg-green-50";
    case "expired":
      return "text-red-600 bg-red-50";
    case "suspended":
      return "text-orange-600 bg-orange-50";
    case "inactive":
      return "text-gray-600 bg-gray-50";
    default:
      return "text-gray-600 bg-gray-50";
  }
}
