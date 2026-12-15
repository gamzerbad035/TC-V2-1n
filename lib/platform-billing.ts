export type Invoice = {
  organization_id: string;
  target_plan: string;
  mode: string;
  status: string;
  paid_at: string | null;
  provider_id: string | null;
  reference: string;
  amount_kobo: number;
  purpose: string;
  created_at: string;
  change_type: string;
  expires_at: string;
};
export type Registration = {
  id: string;
  status: string;
  subscription_plan?: string | null;
};
export function registrationReceipts(rows: Invoice[], mode: string) {
  const verified = new Map<string, Invoice>();
  for (const r of rows) {
    if (
      r.purpose !== "registration" ||
      r.mode !== mode ||
      !r.target_plan ||
      !r.provider_id ||
      !r.paid_at ||
      r.status !== (mode === "test" ? "test" : "completed")
    )
      continue;
    const key = r.organization_id + ":" + r.target_plan;
    const last = verified.get(key);
    if (!last || Date.parse(r.paid_at) > Date.parse(last.paid_at!))
      verified.set(key, r);
  }
  return (o: Registration) => verified.get(o.id + ":" + o.subscription_plan);
}
export function readyForCheck(o: Registration, receipt?: Invoice) {
  return (
    o.status === "pending" && (o.subscription_plan === "trial" || !!receipt)
  );
}
export function billingLabel(
  o: Registration & {
    subscription_status: string;
    subscription_end_date?: string | null;
  },
  receipt?: Invoice,
  now = Date.now(),
) {
  if (readyForCheck(o, receipt)) return "Background check";
  if (o.status === "rejected") return "Declined";
  if (o.status === "pending" || o.subscription_status === "pending_payment")
    return "Awaiting payment";
  if (
    ["active", "trial"].includes(o.subscription_status) &&
    o.subscription_end_date &&
    Date.parse(o.subscription_end_date) <= now
  )
    return "Expired";
  return (
    (
      {
        active: "Active",
        trial: "Trial",
        expired: "Expired",
        cancelled: "Cancelled",
        suspended: "Suspended",
        paused: "Paused",
      } as Record<string, string>
    )[o.subscription_status] || "Unavailable"
  );
}
export function invoiceLabel(i: Invoice, now = Date.now()) {
  if (i.status === "review_required") return "Payment exception";
  if (i.provider_id && i.paid_at) {
    if (i.mode === "test") return "Test payment";
    if (i.status === "scheduled") return "Scheduled";
    if (i.status === "completed") return "Paid";
  }
  return Date.parse(i.expires_at) <= now ? "Checkout expired" : "Unconfirmed";
}
export function planName(plan?: string | null) {
  return plan === "trial"
    ? "Free trial"
    : plan?.replaceAll("_", " ").replace(/\b\w/g, (ch) => ch.toUpperCase()) ||
        "No plan";
}
export function lagosDate(value?: string | null) {
  return value
    ? new Date(value).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Africa/Lagos",
      })
    : "—";
}

export function effectiveTerm<
  T extends {
    scheduled_subscription_plan?: string | null;
    scheduled_subscription_start?: string | null;
    scheduled_subscription_end?: string | null;
  },
>(o: T, now: number) {
  if (
    !o.scheduled_subscription_plan ||
    !o.scheduled_subscription_start ||
    !(Date.parse(o.scheduled_subscription_start) <= now)
  )
    return o;
  return {
    ...o,
    subscription_plan: o.scheduled_subscription_plan,
    subscription_end_date: o.scheduled_subscription_end,
    subscription_status: "active",
    scheduled_subscription_plan: null,
  };
}
