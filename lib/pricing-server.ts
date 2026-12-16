import { createAdminClient } from "@/lib/supabase/server";
import { type PricingRevision, validPrices } from "@/lib/plan-prices";

export const revisionFields = "revision,prices,published_at";
export async function currentPricing(): Promise<PricingRevision> {
  const { data, error } = await createAdminClient()
    .from("subscription_pricing")
    .select(revisionFields)
    .order("revision", { ascending: false })
    .limit(1)
    .single();
  if (error || !data || !validPrices(data.prices))
    throw Error("Pricing unavailable. Please retry.");
  return data;
}
