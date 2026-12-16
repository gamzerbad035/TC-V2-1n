import { platformActor, recordAdminEvent } from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";
import { paidPlans, validPrices } from "@/lib/plan-prices";
import { currentPricing, revisionFields } from "@/lib/pricing-server";
const fail = (error = "Pricing unavailable. Please try again.", status = 503) =>
  Response.json({ error }, { status });
const stale = () =>
  fail(
    "Prices changed while you were editing. Reload the latest prices and review your changes.",
    409,
  );
async function publisher() {
  const actor = await platformActor();
  if (!actor) return null;
  const { data, error } = await createAdminClient()
    .from("super_admins")
    .select("id")
    .eq("user_id", actor.userId)
    .eq("role", "super_admin")
    .eq("status", "active")
    .maybeSingle();
  if (error) throw error;
  return data ? actor : null;
}
export async function GET() {
  try {
    if (!(await publisher())) return fail("Access denied.", 403);
    const { data, error } = await createAdminClient()
      .from("subscription_pricing")
      .select(revisionFields)
      .order("revision", { ascending: false })
      .limit(6);
    if (error || !data?.length || !data.every((r) => validPrices(r.prices)))
      return fail();
    return Response.json(
      { revisions: data },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return fail();
  }
}
export async function POST(req: Request) {
  try {
    const actor = await publisher();
    if (!actor) return fail("Access denied.", 403);
    if (!req.headers.get("content-type")?.startsWith("application/json"))
      return fail("Invalid request.", 400);
    const input = await req.json().catch(() => null);
    const prices: unknown = input?.prices;
    if (!validPrices(prices) || !Number.isSafeInteger(input.revision))
      return fail(
        "Enter a whole naira amount between ₦1 and ₦999,999,999 for each price.",
        400,
      );
    const prior = await currentPricing();
    if (input.revision !== prior.revision) return stale();
    const changes = paidPlans
      .filter((k) => prior.prices[k] !== prices[k])
      .map((plan) => ({ plan, from: prior.prices[plan], to: prices[plan] }));
    if (!changes.length) return fail("There are no changes to publish.", 400);
    const { data, error } = await createAdminClient()
      .from("subscription_pricing")
      .insert({
        revision: prior.revision + 1,
        prices,
        published_by: actor.userId,
      })
      .select(revisionFields)
      .single();
    if (error?.code === "23505" || error?.message === "stale_revision")
      return stale();
    if (error?.message === "discount_conflict")
      return fail(
        "A fixed discount would cover the full price. Adjust or pause the promotion before publishing.",
        422,
      );
    if (error || !data) return fail();
    await recordAdminEvent(req, actor, "pricing.published", "success", {
      revision: data.revision,
      changes,
    });
    return Response.json({ revision: data });
  } catch {
    return fail();
  }
}
