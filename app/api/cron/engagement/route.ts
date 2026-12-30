import { currentPricing } from "@/lib/pricing-server";
import { priceKobo } from "@/lib/plan-prices";
import { deliverIssue } from "@/lib/newsletter-delivery";
import { createAdminClient } from "@/lib/supabase/server";
import { reminderDay, money } from "@/lib/engagement";
import { primaryRegistrationEmail } from "@/lib/cooperative-registration-notifications";
import { cooperativePortalUrl } from "@/lib/cooperative-portal-url";
import {
  sendTrackedNotification,
  notificationEmail,
} from "@/lib/notification-email";
import { consoleSettings } from "@/lib/console/server";

import {
  SUBSCRIPTION_PLANS,
  type SubscriptionPlan,
} from "@/lib/utils/subscription";
export const maxDuration = 300;
export async function GET(req: Request) {
  if (
    !process.env.CRON_SECRET ||
    req.headers.get("authorization") !== "Bearer " + process.env.CRON_SECRET
  )
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  const db = createAdminClient(),
    now = new Date().toISOString();
  let failed = 0;
  try {
    try {
      const expiry = await db.from("member_identity_reviews").update({state:"invalidated",invalidated_at:now})
        .eq("method","documents").eq("state","pending").lte("requested_at",new Date(Date.now()-7*86400000).toISOString());
      if(expiry.error) throw Error();
    } catch {
      console.error("Identity evidence cleanup needs review");
      failed++;
    }
    const deadline = Date.now() + 270000;
    await db.from("newsletter_requests").delete().lte("expires_at", now);
    const settings = await db
      .from("engagement_settings")
      .select("reminders")
      .single();
    if (settings.error) throw settings.error;
    if (settings.data.reminders) {
      const { prices } = await currentPricing();
      for (let offset = 0; ; offset += 100) {
        const rows = await db
          .from("organizations")
          .select(
            "id,name,subscription_end_date,subscription_plan,subscription_status,scheduled_subscription_plan",
          )
          .in("status", ["active", "approved"])
          .gte(
            "subscription_end_date",
            new Date(Date.now() - 9 * 86400000).toISOString(),
          )
          .lte(
            "subscription_end_date",
            new Date(Date.now() + 32 * 86400000).toISOString(),
          )
          .order("id")
          .range(offset, offset + 99);
        if (rows.error) throw rows.error;
        for (const org of rows.data) {
          const days = reminderDay(org);
          if (days === null) continue;
          try {
            const email = await primaryRegistrationEmail(org.id);
            if (!email) {
              failed++;
              continue;
            }
            const plan =
                SUBSCRIPTION_PLANS[org.subscription_plan as SubscriptionPlan],
              trial = plan.tier === "trial";
            const date =
              new Date(org.subscription_end_date).toLocaleString("en-GB", {
                dateStyle: "long",
                timeStyle: "short",
                timeZone: "Africa/Lagos",
              }) + " WAT";
            const url = await cooperativePortalUrl(
              org.id,
              "/auth/cooperative/subscription",
            );
            const title =
              days < 0
                ? "Your CoovantaOS subscription has ended"
                : (trial
                    ? "Your CoovantaOS trial"
                    : "Your " + plan.name + " subscription") +
                  " ends " +
                  (days === 1 ? "tomorrow" : "in " + days + " days");
            const paragraphs = [
              org.name,
              trial
                ? "Your free trial ends on " +
                  date +
                  ". Choose a plan to continue. No payment is due for the trial."
                : "Your " +
                  plan.name +
                  " subscription " +
                  (days < 0 ? "ended" : "ends") +
                  " on " +
                  date +
                  ". The regular renewal price is " +
                  money(
                    priceKobo(
                      prices,
                      org.subscription_plan as SubscriptionPlan,
                    ),
                  ) +
                  ". Review your invoice and any available discount before you pay.",
              "Manage your subscription\n" + url,
            ];
            const current = await db
              .from("organizations")
              .select("id")
              .eq("id", org.id)
              .eq("subscription_end_date", org.subscription_end_date)
              .eq("subscription_status", org.subscription_status)
              .eq("subscription_plan", org.subscription_plan)
              .is("scheduled_subscription_plan", null)
              .in("status", ["active", "approved"])
              .maybeSingle();
            if (current.error) throw current.error;
            if (!current.data) continue;
            if (
              !(await sendTrackedNotification({
                key: ["renewal", org.id, org.subscription_end_date, days].join(
                  ":",
                ),
                org: org.id,
                event: "subscription.reminder",
                email,
                title,
                paragraphs,
                html: notificationEmail(title, paragraphs).html.replace(
                  url,
                  '<a href="' + url + '">View plans and billing</a>',
                ),
              }))
            )
              failed++;
          } catch {
            failed++;
          }
        }
        if (rows.data.length < 100) break;
      }
    }
    const campaigns = await db
      .from("engagement_campaigns")
      .select("*")
      .eq("active", true)
      .in("kind", ["newsletter", "update"])
      .lte("starts_at", now)
      .gt("ends_at", now);
    if (campaigns.error) throw campaigns.error;
    if (
      campaigns.data.length &&
      (await consoleSettings()).email_broadcasts_enabled
    ) {
      for (const c of campaigns.data) {
        if (Date.now() >= deadline) break;
        failed += (await deliverIssue(c, deadline)).failed;
      }
    }
    return Response.json({ failed }, { status: failed ? 503 : 200 });
  } catch {
    return Response.json(
      { error: "Scheduled delivery unavailable." },
      { status: 503 },
    );
  }
}
