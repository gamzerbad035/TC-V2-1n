import { type SubscriptionPlan } from "./utils/subscription";

export const tiers = ["basic", "standard", "premium"] as const;
export const cycles = ["monthly", "annual"] as const;
export type PaidPlan = Exclude<SubscriptionPlan, "trial">;
export type PlanPrices = Record<PaidPlan, number>; // whole naira
export type PricingRevision = {
  revision: number;
  prices: PlanPrices;
  published_at: string;
};
export const paidPlans = tiers.flatMap((tier) =>
  cycles.map((cycle) => `${tier}_${cycle}` as const),
);
export function validPrices(raw: unknown): raw is PlanPrices {
  if (
    !raw ||
    typeof raw !== "object" ||
    Array.isArray(raw) ||
    Object.keys(raw).length !== paidPlans.length
  )
    return false;
  return paidPlans.every((key) => {
    const amount = (raw as PlanPrices)[key];
    return Number.isSafeInteger(amount) && amount > 0 && amount <= 999999999;
  });
}
export function priceKobo(prices: PlanPrices, code: SubscriptionPlan) {
  return code === "trial" ? 0 : prices[code] * 100;
}
