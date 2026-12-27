import { popupOptions } from "@/lib/popup";
import { currentPricing } from "@/lib/pricing-server";
import { paidPlans, priceKobo } from "@/lib/plan-prices";
import { createAdminClient } from "@/lib/supabase/server";
import { cooperativeActor } from "@/lib/console/server";
import { matchesAudience } from "@/lib/engagement";
import { allowAuthRequest } from "@/lib/auth-actions";
import { offerPrice } from "@/lib/offer-price";
import {
  SUBSCRIPTION_PLANS,
  type SubscriptionPlan,
} from "@/lib/utils/subscription";
export async function GET(req: Request) {
  try {
    const view = new URL(req.url).searchParams.get("view"),
      dashboard = view === "dashboard";
    const actor = dashboard ? await cooperativeActor() : null;
    if (dashboard && !actor) return Response.json({}, { status: 401 });
    const db = createAdminClient(),
      now = new Date().toISOString();
    const { data, error } = await db
      .from("engagement_campaigns")
      .select("kind,id,title,body,config,audience,ends_at")
      .eq("active", true)
      .lte("starts_at", now)
      .gt("ends_at", now)
      .order("starts_at", { ascending: false });
    if (error) throw error;
    const catalog = await currentPricing();
    const base = Object.fromEntries(
      paidPlans.map((p) => [p, priceKobo(catalog.prices, p)]),
    );
    const prices: Record<string, number> = {};
    if (data.some((c) => c.kind === "discount" && !c.config.code)) {
      await Promise.all(
        (Object.keys(SUBSCRIPTION_PLANS) as SubscriptionPlan[])
          .filter((p) => p !== "trial")
          .map(async (p) => {
            const price = await offerPrice(
              p,
              dashboard ? "subscription" : "registration",
              "",
              catalog.prices,
            );
            if (price.discount_id) prices[p] = price.amount_kobo;
          }),
      );
    }
    const ads = data
      .filter(
        (c) =>
          ["banner", "popup"].includes(c.kind) &&
          (actor
            ? matchesAudience(c.audience, actor.organization)
            : c.audience === "public"),
      )
      .map(({ kind, title, body, config, id, ends_at }) => ({
        kind,
        title,
        body,
        cta: config.cta,
        ...(kind === "popup" ? popupOptions(config) : {}),
        id,
        ends_at,
      }));
    return Response.json(
      { prices, ads, base, revision: catalog.revision },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json({ error: "Offers unavailable" }, { status: 503 });
  }
}
export async function POST(req: Request) {
  try {
    if (
      !(await allowAuthRequest(
        "offer-check:" + (req.headers.get("x-vercel-forwarded-for") || "local"),
        25,
      ))
    )
      return Response.json({ error: "Please retry shortly." }, { status: 429 });
    const { target, code } = await req.json();
    if (
      typeof target !== "string" ||
      !Object.hasOwn(SUBSCRIPTION_PLANS, target) ||
      typeof code !== "string"
    )
      throw Error();
    const price = await offerPrice(
      target as SubscriptionPlan,
      "registration",
      code,
    );
    return Response.json({ amount: price.amount_kobo });
  } catch {
    return Response.json(
      { error: "Check your promotion code and selected plan." },
      { status: 400 },
    );
  }
}
