import { createAdminClient } from "@/lib/supabase/server";
import { sendTrackedNotification } from "@/lib/notification-email";
import { siteUrl } from "@/lib/auth-input";
import { newsletterMail } from "@/lib/newsletter-mail";
import type { Campaign } from "@/lib/engagement";

// The database filters prior claims and deduplicates the two lists before applying a batch limit.
export async function deliverIssue(
  c: Campaign,
  deadline: number,
  maximum = 300,
) {
  const db = createAdminClient();
  let sent = 0,
    failed = 0;
  while (Date.now() < deadline && sent + failed < maximum) {
    const limit = Math.min(40, maximum - sent - failed);
    const { data: rows, error } = await db.rpc("newsletter_queue", {
      p_campaign: c.id,
      p_limit: limit,
    });
    if (error) throw error;
    if (!rows.length) break;
    let progress = 0;
    for (const row of rows) {
      if (Date.now() >= deadline) break;
      const live = db
        .from("engagement_campaigns")
        .select("id")
        .eq("id", c.id!)
        .eq("active", true)
        .gt("ends_at", new Date().toISOString())
        .maybeSingle();
      const opted = row.organization_id
        ? db
            .from("engagement_preferences")
            .select("user_id,email")
            .eq("token", row.token)
            .eq("subscribed", true)
            .maybeSingle()
        : db
            .from("newsletter_subscribers")
            .select("email")
            .eq("token", row.token)
            .is("unsubscribed_at", null)
            .maybeSingle();
      const [campaign, consent] = await Promise.all([live, opted]);
      if (campaign.error || consent.error)
        throw Error("Unable to check subscription.");
      if (!campaign.data) return { sent, failed };
      if (
        !consent.data ||
        consent.data.email.toLowerCase().trim() !== row.email
      )
        continue;
      if (row.organization_id) {
        if (!("user_id" in consent.data)) continue;
        const owner = await db
          .from("organization_admins")
          .select("user_id")
          .eq("organization_id", row.organization_id)
          .eq("user_id", consent.data.user_id)
          .eq("status", "active")
          .eq("email", consent.data.email)
          .maybeSingle();
        if (owner.error) throw owner.error;
        if (!owner.data) continue;
      }
      const url = siteUrl() + "/unsubscribe?token=" + row.token;
      const { paragraphs, html } = newsletterMail(c, url);
      const ok = await sendTrackedNotification({
        key: row.event_key,
        email: row.email,
        org: row.organization_id,
        event: "marketing." + c.kind,
        campaign: c.id,
        title: c.title,
        paragraphs,
        html,
        unsubscribeUrl: siteUrl() + "/api/unsubscribe?token=" + row.token,
      });
      if (ok) sent++;
      else failed++;
      progress++;
      // Pace individual, private deliveries. Leave unsent rows available for the next run.
      if (sent + failed < maximum) await new Promise((r) => setTimeout(r, 550));
    }
    if (rows.length < limit || !progress) break;
  }
  return { sent, failed };
}
