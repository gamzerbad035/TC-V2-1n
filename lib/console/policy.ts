import { brandedMail, withContact } from "../email-brand";
import { z } from "zod";
import { SUBSCRIPTION_PLANS } from "@/lib/utils/subscription";
export const announcementInput = z
  .object({
    title: z.string().trim().min(1).max(160),
    message: z.string().trim().min(1).max(10000),
    category: z.enum(["maintenance", "announcement", "alert"]),
    send_email: z.boolean().default(false),
    expires_at: z.string().datetime().nullable().default(null),
    request_id: z.string().uuid(),
  })
  .strict()
  .refine((v) => !v.expires_at || Date.parse(v.expires_at) > Date.now(), {
    message: "Expiry must be in the future",
    path: ["expires_at"],
  });
export const settingsInput = z
  .object({
    platform_name: z.string().trim().min(1).max(80),
    support_email: z.string().trim().email().max(254),
    countdown_enabled: z.boolean().optional(),
    maintenance_enabled: z.boolean().optional(),
    email_broadcasts_enabled: z.boolean(),
    member_broadcasts_enabled: z.boolean(),
    maintenance_notice: z.string().trim().max(1000),
  })
  .strict();
export function canPublishMemberAnnouncements(
  org: {
    status: string;
    subscription_plan: string;
    subscription_status: string;
    subscription_end_date: string | null;
  },
  enabled = true,
  now = Date.now(),
) {
  const plan =
    SUBSCRIPTION_PLANS[
      org.subscription_plan as keyof typeof SUBSCRIPTION_PLANS
    ];
  return (
    enabled &&
    ["active", "approved"].includes(org.status) &&
    org.subscription_status === "active" &&
    !!org.subscription_end_date &&
    Number.isFinite(Date.parse(org.subscription_end_date)) &&
    Date.parse(org.subscription_end_date) > now &&
    (plan?.tier === "standard" || plan?.tier === "premium")
  );
}
export function escapeHtml(text: string) {
  return text.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
}
export function announcementEmail(
  title: string,
  message: string,
  platform: string,
  support: string,
) {
  return {
    subject: `${platform}: ${title}`,
    text: withContact(message),
    html: brandedMail(
      title,
      `<div style="white-space:pre-wrap;line-height:1.7">${escapeHtml(message)}</div><p>Questions? ${escapeHtml(support)}</p>`,
      platform + " · Service notice",
    ),
  };
}
