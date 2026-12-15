import { createAdminClient } from "@/lib/supabase/server";
import { clientDevice } from "@/lib/client-device";
const escape = (v: unknown) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
export function notificationEmail(title: string, paragraphs: string[]) {
  const text = [title, ...paragraphs, "CoovantaOS"].join("\n\n");
  const html = `<!doctype html><html><body style="margin:0;background:#f3f5fa;font-family:Arial,sans-serif;color:#18243b"><main style="max-width:600px;margin:32px auto;background:white;border-radius:16px;overflow:hidden"><header style="padding:24px 32px;background:#0055E7;color:white;font-weight:bold;font-size:22px">CoovantaOS</header><section style="padding:32px"><h1 style="font-size:22px;margin-top:0">${escape(title)}</h1>${paragraphs.map((p) => `<p style="line-height:1.7;white-space:pre-wrap">${escape(p)}</p>`).join("")}</section><footer style="padding:20px 32px;background:#f8f9fc;color:#657187;font-size:12px">Account notification · CoovantaOS</footer></main></body></html>`;
  return { text, html };
}
/** Claim before delivery. An ambiguous provider response is never blindly resent. */
export async function sendTrackedNotification(input: {
  key: string;
  event: string;
  email: string;
  org?: string | null;
  member?: string | null;
  title: string;
  paragraphs: string[];
  html?: string;
  campaign?: string;
}) {
  try {
    const db = createAdminClient();
    const claim = await db
      .from("notification_email_deliveries")
      .insert({
        event_key: input.key,
        event: input.event,
        recipient: input.email,
        organization_id: input.org || null,
        member_id: input.member || null,
        status: "sending",
        ...((input.event.startsWith("activity.") ||
          [
            "login.success",
            "subscription.expired",
            "subscription.reminder",
            "subscription.receipt",
            "marketing.newsletter",
            "marketing.update",
          ].includes(input.event)) &&
        input.org
          ? {
              inbox_title: input.title,
              inbox_message: input.paragraphs
                .slice(0, input.campaign ? -1 : undefined)
                .join("\n\n"),
              campaign_id: input.campaign || null,
            }
          : {}),
      })
      .select("event_key")
      .maybeSingle();
    if (claim.error || !claim.data) {
      if (claim.error?.code === "23505") {
        const prior = await db
          .from("notification_email_deliveries")
          .select("status")
          .eq("event_key", input.key)
          .eq("recipient", input.email)
          .maybeSingle();
        return !prior.error && prior.data?.status === "sent";
      }
      return false;
    }
    const { sendEmail } = await import("@/lib/email");
    const result = await sendEmail({
      to: input.email,
      subject: input.title,
      ...notificationEmail(input.title, input.paragraphs),
      ...(input.html ? { html: input.html } : {}),
    });
    await db
      .from("notification_email_deliveries")
      .update({
        status: result.success ? "sent" : "failed",
        provider_message_id: result.messageId || null,
        finished_at: new Date().toISOString(),
      })
      .eq("event_key", input.key);
    return result.success;
  } catch {
    console.error("Account email notification unavailable", {
      event: input.event,
    });
    return false;
  }
}
export async function sendLoginEmail(
  request: Request,
  actor: { email: string; organizationId: string | null; kind: string },
  event: string,
) {
  if (
    !actor.email ||
    !["login.success", "member.login_success", "staff.login_success"].includes(
      event,
    )
  )
    return;
  const trusted =
    process.env.VERCEL === "1" || process.env.TRUST_PROXY_HEADERS === "true";
  const { isIP } = await import("node:net");
  const ip = (
    request.headers.get(
      process.env.VERCEL === "1" ? "x-vercel-forwarded-for" : "x-forwarded-for",
    ) || ""
  )
    .split(",")[0]
    .trim();
  const device = clientDevice(request.headers.get("user-agent"));
  const time = new Intl.DateTimeFormat("en-NG", {
    timeZone: "Africa/Lagos",
    dateStyle: "full",
    timeStyle: "long",
  }).format(new Date());
  await sendTrackedNotification({
    key: `login:${crypto.randomUUID()}`,
    event,
    org: actor.organizationId,
    email: actor.email,
    title: "New sign-in to your CoovantaOS account",
    paragraphs: [
      "We detected a new sign-in to your CoovantaOS account.",
      `Time: ${time}\nBrowser: ${device.browser}\nDevice: ${device.device} · ${device.os}\nIP address: ${trusted && isIP(ip) ? ip : "Unavailable"}`,
      "If this was you, no action is needed. If you do not recognize this sign-in, reset your password through the CoovantaOS sign-in page and contact your administrator or support immediately.",
    ],
  });
}
