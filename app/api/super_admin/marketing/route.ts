import {
  platformActor,
  recordAdminEvent,
  consoleSettings,
} from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";
import { currentPricing } from "@/lib/pricing-server";
import { campaignInput } from "@/lib/engagement";
import { sendEmail } from "@/lib/email";
import { newsletterMail } from "@/lib/newsletter-mail";
import { deliverIssue } from "@/lib/newsletter-delivery";
export const maxDuration = 60;
import { allowAuthRequest } from "@/lib/auth-actions";
const fail = (error = "Campaigns unavailable. Please retry.", status = 503) =>
  Response.json({ error }, { status });
export async function GET() {
  try {
    const actor = await platformActor();
    if (!actor) return fail("Access denied.", 403);
    const db = createAdminClient();
    const [campaigns, prefs, settings, policy, website, enquiries] =
      await Promise.all([
        db
          .from("engagement_campaigns")
          .select("*")
          .order("created_at", { ascending: false }),
        db
          .from("engagement_preferences")
          .select("user_id", { count: "exact", head: true })
          .eq("subscribed", true),
        db.from("engagement_settings").select("reminders").single(),
        consoleSettings(),
        db
          .from("newsletter_subscribers")
          .select("email", { head: true, count: "exact" })
          .is("unsubscribed_at", null),
        db
          .from("website_enquiries")
          .select("id", { head: true, count: "exact" })
          .eq("resolved", false),
      ]);
    if (
      campaigns.error ||
      settings.error ||
      prefs.error ||
      website.error ||
      enquiries.error
    )
      return fail();
    const metrics = await db.rpc("engagement_totals");
    if (metrics.error) return fail();
    return Response.json(
      {
        reminders: settings.data.reminders,
        subscribers: prefs.count,
        website: website.count,
        enquiries: enquiries.count,
        scheduled: !!process.env.CRON_SECRET,
        mail: !!process.env.RESEND_API_KEY,
        broadcasts: policy.email_broadcasts_enabled,
        campaigns: campaigns.data.map((c) => ({
          ...c,
          ...metrics.data.find((m: any) => m.campaign_id === c.id),
        })),
      },
      { headers: { "Cache-Control": "private,no-store" } },
    );
  } catch {
    return fail();
  }
}
export async function POST(request: Request) {
  try {
    const actor = await platformActor();
    if (!actor) return fail("Access denied.", 403);
    if (!request.headers.get("content-type")?.startsWith("application/json"))
      return fail("Invalid request.", 400);
    const { action, id, campaign, value } = await request.json();
    const db = createAdminClient(),
      table = "engagement_campaigns";
    let result;
    if (action === "reminders" && typeof value === "boolean") {
      if (value && (!process.env.CRON_SECRET || !process.env.RESEND_API_KEY))
        return fail("Configure scheduled delivery first.", 409);
      result = await db
        .from("engagement_settings")
        .update({ reminders: value })
        .eq("singleton", true)
        .select()
        .single();
    } else if (action === "send" && typeof id === "string") {
      const { data: c, error } = await db
        .from(table)
        .select("*")
        .eq("id", id)
        .eq("active", true)
        .in("kind", ["newsletter", "update"])
        .single();
      if (
        error ||
        !c ||
        Date.parse(c.starts_at) > Date.now() ||
        Date.parse(c.ends_at) <= Date.now()
      )
        return fail(
          "Only active issues within their delivery window can be sent.",
          409,
        );
      if (
        !process.env.RESEND_API_KEY ||
        !(await consoleSettings()).email_broadcasts_enabled
      )
        return fail("Email broadcasts are disabled.", 409);
      if (!(await allowAuthRequest("issue:" + actor.userId, 20)))
        return fail("Please wait before starting another batch.", 429);
      const counts = await deliverIssue(c, Date.now() + 44000, 40);
      await recordAdminEvent(request, actor, "marketing.send", "success", {
        id,
        ...counts,
      });
      return Response.json({ ok: true, ...counts });
    } else if (action === "save" || action === "test") {
      let row;
      try {
        row = campaignInput(
          campaign,
          campaign?.kind === "discount"
            ? (await currentPricing()).prices
            : undefined,
        );
      } catch (e) {
        return fail(
          e instanceof Error ? e.message : "Check campaign details.",
          400,
        );
      }
      if (action === "test") {
        if (
          !["newsletter", "update"].includes(row.kind) ||
          !(await allowAuthRequest("marketing-test:" + actor.userId, 5))
        )
          return fail("Test unavailable. Retry later.", 429);
        const { html, text } = newsletterMail(row);
        const sent = await sendEmail({
          to: actor.email,
          subject: "[Preview] " + row.title,
          html,
          text,
        });
        if (!sent.success) return fail("Could not send preview.");
      } else
        result = await (
          id
            ? db.from(table).update(row).eq("id", id).eq("launched", false)
            : db.from(table).insert(row)
        )
          .select("id")
          .single();
    } else if (
      ["activate", "pause", "delete"].includes(action) &&
      typeof id === "string"
    ) {
      if (action === "activate") {
        const { data } = await db.from(table).select("*").eq("id", id).single();
        if (!data || Date.parse(data.ends_at) <= Date.now())
          return fail("This campaign has ended.", 409);
        if (
          ["newsletter", "update"].includes(data.kind) &&
          (!process.env.RESEND_API_KEY ||
            !(await consoleSettings()).email_broadcasts_enabled)
        )
          return fail(
            "Enable email broadcasts and configure email delivery first.",
            409,
          );
      }
      result = await (
        action === "delete"
          ? db
              .from(table)
              .delete()
              .or("launched.eq.false,kind.in.(newsletter,update)")
          : db
              .from(table)
              .update(
                action === "activate"
                  ? { active: true, launched: true }
                  : { active: false },
              )
      )
        .eq("id", id)
        .select("id")
        .single();
    } else return fail("Unknown action.", 400);
    if (result?.error?.message === "discount_conflict")
      return fail(
        "This discount covers the full price of a package. Review current pricing.",
        409,
      );
    if (result?.error)
      return fail("Could not update. Refresh and try again.", 409);
    await recordAdminEvent(request, actor, "marketing." + action, "success", {
      id: result?.data?.id || id,
      enabled: value,
    });
    return Response.json({ ok: true });
  } catch {
    return fail();
  }
}
