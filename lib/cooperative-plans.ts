import { SUBSCRIPTION_PLANS } from "@/lib/utils/subscription";
export function cooperativeLogPolicy(plan: string) {
  const tier =
    SUBSCRIPTION_PLANS[plan as keyof typeof SUBSCRIPTION_PLANS]?.tier ||
    "trial";
  return tier === "premium"
    ? { tier, days: 365, limit: 1000, filters: true, export: true }
    : tier === "standard"
      ? { tier, days: 90, limit: 250, filters: true, export: false }
      : { tier, days: 7, limit: 50, filters: false, export: false };
}
export function csvCell(value: unknown) {
  let s = String(value ?? "");
  if (/^[\s]*[=+\-@]/.test(s)) s = "'" + s;
  return '"' + s.replaceAll('"', '""') + '"';
}
