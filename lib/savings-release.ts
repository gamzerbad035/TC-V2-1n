import { savingsAmount, savingsDay } from "./savings-goal";
type RequestInfo = {
  savings_plan_id: string;
  status: string;
  amount: number | string;
  release_destination?: string | null;
};
export function withdrawalView(
  r: Pick<RequestInfo, "status" | "release_destination">,
) {
  if (!["pending", "approved"].includes(r.status)) return "history";
  if (r.release_destination !== "wallet") return "reconcile";
  return r.status === "approved" ? "release" : "review";
}
export function withdrawalLabel(
  r: Pick<RequestInfo, "status" | "release_destination">,
) {
  switch (withdrawalView(r)) {
    case "reconcile":
      return "Awaiting reconciliation";
    case "review":
      return "Awaiting review";
    case "release":
      return "Approved · awaiting wallet release";
    default:
      return r.status === "completed" && r.release_destination === "wallet"
        ? "Released to wallet"
        : r.status === "rejected"
          ? "Declined"
          : r.status;
  }
}
export function goalFunds(
  plan: {
    id: string;
    status: string;
    current_amount: number;
    lock_until_target: boolean;
    target_amount: number;
    target_date?: string | null;
  },
  requests: RequestInfo[] | null,
  day = savingsDay(),
) {
  if (
    !requests ||
    plan.current_amount == null ||
    !Number.isFinite(Number(plan.current_amount))
  )
    return null;
  let reserved = 0;
  for (const r of requests) {
    if (
      r.savings_plan_id !== plan.id ||
      !["pending", "approved"].includes(r.status)
    )
      continue;
    const amount = savingsAmount(r.amount);
    if (amount == null) return null;
    reserved += Math.round(amount * 100);
  }
  const locked = Boolean(
    (plan.target_date && plan.target_date > day) ||
    (plan.lock_until_target &&
      Number(plan.current_amount) < Number(plan.target_amount)),
  );
  const available =
    locked || !["active", "completed"].includes(plan.status)
      ? 0
      : Math.max(0, Math.round(plan.current_amount * 100) - reserved) / 100;
  return {
    reserved: reserved / 100,
    unreserved:
      Math.max(0, Math.round(plan.current_amount * 100) - reserved) / 100,
    available,
    locked,
  };
}
