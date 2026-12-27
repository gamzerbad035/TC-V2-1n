import { popupOptions, type PopupOptions } from "./popup";
import type { PlanPrices, PaidPlan } from "./plan-prices";
import { isNewsletterImage } from "./newsletter-image";
import {
  SUBSCRIPTION_PLANS,
  type SubscriptionPlan,
} from "@/lib/utils/subscription";
export const types = {
  newsletter: "Newsletter",
  update: "Product update",
  discount: "Discount",
  banner: "Banner",
  popup: "Pop-up",
};
export type Campaign = {
  id?: string;
  kind: keyof typeof types;
  title: string;
  body: string;
  audience: string;
  starts_at: string;
  ends_at: string;
  config: PopupOptions & {
    unit: "percent" | "naira";
    value: number;
    code: string;
    purpose: string;
    plan: string;
    cta: string;
    includeWebsite?: boolean;
  };
  active?: boolean;
  launched?: boolean;
  sent?: number;
  failed?: number;
  redeemed?: number;
};
export function campaignInput(v: Campaign, prices?: PlanPrices) {
  const kind = v.kind,
    title = v.title.trim(),
    body = v.body.trim(),
    audience = v.audience;
  const starts_at = new Date(v.starts_at).toISOString(),
    ends_at = new Date(v.ends_at).toISOString();
  if (
    !Object.hasOwn(types, kind) ||
    !title ||
    title.length > 120 ||
    /[\r\n]/.test(title) ||
    body.length > 5000 ||
    ends_at <= starts_at ||
    Date.parse(ends_at) <= Date.now()
  )
    throw Error("Check the title, message and campaign dates.");
  if (
    ![
      "public",
      "all",
      "basic",
      "premium",
      "standard",
      "trial",
      "expired",
    ].includes(audience)
  )
    throw Error("Choose an audience.");
  const config = v.config;
  const base = { kind, title, body, audience, starts_at, ends_at };
  if (kind === "discount") {
    const code = config.code.trim().toUpperCase(),
      { unit, value, plan, purpose } = config;
    if (
      !["registration", "subscription", "all"].includes(purpose) ||
      !(
        plan === "all" ||
        (plan !== "trial" && Object.hasOwn(SUBSCRIPTION_PLANS, plan))
      ) ||
      !["percent", "naira"].includes(unit) ||
      !Number.isSafeInteger(value) ||
      value < 1 ||
      !/^([A-Z0-9_-]{3,24})?$/.test(code)
    )
      throw Error(
        "Use a positive whole discount and an optional code of 3–24 characters.",
      );
    const lowest = prices
      ? plan === "all"
        ? Math.min(...Object.values(prices))
        : prices[plan as PaidPlan]
      : 0;
    if (value >= (unit === "percent" ? 100 : lowest))
      throw Error(
        "The discount must leave a positive checkout amount for every eligible plan.",
      );
    return {
      ...base,
      audience: "all",
      config: { code, unit, value, plan, purpose },
    };
  }
  if (!body) throw Error("Enter your message.");
  if (kind === "newsletter" || kind === "update") {
    const image = config?.image,
      alt = config?.alt?.trim();
    if (image && (!isNewsletterImage(image) || !alt || alt.length > 180))
      throw Error(
        "Upload a valid image and describe it in 180 characters or fewer.",
      );
    return {
      ...base,
      config: {
        ...(image ? { image, alt } : {}),
        ...(audience === "all" && config?.includeWebsite === true
          ? { includeWebsite: true }
          : {}),
      },
    };
  }
  if (body.length > 420 || !["plans", "contact", "none"].includes(config.cta))
    throw Error("Check the action and keep the advert under 421 characters.");
  return {
    ...base,
    config: {
      cta: config.cta,
      ...(kind === "popup" ? popupOptions(config) : {}),
    },
  };
}
export function matchesAudience(
  audience: string,
  org: { subscription_plan: string; subscription_status: string },
) {
  return (
    audience === "all" ||
    (org.subscription_status === "expired"
      ? audience === "expired"
      : ["trial", "active"].includes(org.subscription_status) &&
        org.subscription_plan.split("_")[0] === audience)
  );
}
export const day = (time: number) => Math.floor((time + 3600000) / 86400000);
export function reminderDay(
  org: {
    subscription_end_date: string;
    subscription_plan: string;
    scheduled_subscription_plan?: string;
    subscription_status: string;
  },
  now = Date.now(),
) {
  const end = Date.parse(org.subscription_end_date);
  if (
    !Number.isFinite(end) ||
    org.scheduled_subscription_plan ||
    !Object.hasOwn(SUBSCRIPTION_PLANS, org.subscription_plan)
  )
    return null;
  const d = day(end) - day(now);
  if (d < 0)
    return org.subscription_status === "expired" &&
      org.subscription_plan !== "trial" &&
      [-1, -3, -7].includes(d)
      ? d
      : null;
  if (!["trial", "active"].includes(org.subscription_status)) return null;
  const days =
    org.subscription_plan === "trial"
      ? [3, 1]
      : org.subscription_plan.endsWith("annual")
        ? [30, 14, 7, 3, 1]
        : [7, 3, 1];
  return days.includes(d) ? d : null;
}
export const money = (k: number) =>
  "₦" + (k / 100).toLocaleString("en-NG", { maximumFractionDigits: 2 });
