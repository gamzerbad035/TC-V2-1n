import { currentPricing } from "@/lib/pricing-server";
import { type PlanPrices, priceKobo } from "@/lib/plan-prices";
import { createAdminClient } from "@/lib/supabase/server";
import {
  SUBSCRIPTION_PLANS,
  type SubscriptionPlan,
} from "@/lib/utils/subscription";
export async function offerPrice(
  target: SubscriptionPlan,
  purpose: "registration" | "subscription",
  code = "",
  catalog?: PlanPrices,
) {
  const plan = SUBSCRIPTION_PLANS[target];
  if (
    !plan ||
    target === "trial" ||
    typeof code !== "string" ||
    !/^([a-z0-9_-]{3,24})?$/i.test(code.trim())
  )
    throw Error("Check the promotion code.");
  const base = priceKobo(catalog ?? (await currentPricing()).prices, target);
  const { data, error } = await createAdminClient().rpc("engagement_price", {
    p_plan: target,
    p_amount: base,
    p_purpose: purpose,
    p_code: code.trim(),
  });
  if (error) throw Error("Pricing unavailable. Please retry.");
  const offer = data?.[0];
  if (!offer?.discount_id && code.trim())
    throw Error("That code is invalid, expired or unavailable for this plan.");
  return offer?.discount_id
    ? {
        original_amount_kobo: base,
        amount_kobo: Number(offer.amount_kobo),
        discount_id: offer.discount_id,
      }
    : { amount_kobo: base };
}
