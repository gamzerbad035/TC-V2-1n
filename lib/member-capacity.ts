import {
  SUBSCRIPTION_PLANS,
  type SubscriptionPlan,
} from "@/lib/utils/subscription";
export type MemberUsage = {
  total_members: number | string;
  active_members: number | string;
  pending_members: number | string;
  suspended_members: number | string;
  rejected_members: number | string;
  other_members: number | string;
  admin_count: number | string;
};
export function memberCapacity(plan: string, usage: MemberUsage) {
  const config = SUBSCRIPTION_PLANS[plan as SubscriptionPlan],
    total = Number(usage.total_members),
    limit = config ? config.maxMembers : undefined;
  return {
    total,
    limit,
    percentage:
      typeof limit === "number"
        ? Math.round((total / limit) * 1000) / 10
        : null,
    overLimit: typeof limit === "number" && total > limit,
    statuses: [
      ["Active", Number(usage.active_members)],
      ["Pending", Number(usage.pending_members)],
      ["Suspended", Number(usage.suspended_members)],
      ["Rejected", Number(usage.rejected_members)],
      ["Other", Number(usage.other_members)],
    ].map(([label, count]) => ({
      label: String(label),
      count: Number(count),
      percentage: total ? Math.round((Number(count) / total) * 1000) / 10 : 0,
    })),
  };
}
