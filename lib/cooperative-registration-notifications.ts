import { cooperativePortalUrl } from "@/lib/cooperative-portal-url";
import { createAdminClient } from "@/lib/supabase/server";
import { sendTrackedNotification } from "@/lib/notification-email";
import {
  registrationOpenedEmail,
  registrationEmail,
} from "@/lib/cooperative-registration-email";
import { siteUrl } from "@/lib/auth-input";
const escape = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
export async function sendRegistrationOpened(
  org: { id: string; name: string; cooperative_id: string; status?: string; portal_subdomain?: string },
  email: string,
  trial: boolean,
  attempt?: string,
) {
  const loginUrl = trial && org.status === "active" && org.portal_subdomain
    ? `https://${org.portal_subdomain}.coovantaos.com.ng/login`
    : undefined;
  const template = registrationOpenedEmail(org.name, org.cooperative_id, trial, loginUrl);
  return sendTrackedNotification({
    key: `registration.opened:${org.id}${attempt ? ":resend:" + attempt : ""}`,
    event: "registration.opened",
    org: org.id,
    email,
    title: template.subject,
    html: template.html,
    paragraphs: [
      `${org.name}: your account has been created.`,
      `Cooperative ID: ${org.cooperative_id}`,
      ...(loginUrl ? [
        "Your seven-day trial is active. No payment is required.",
        `Sign in with your Cooperative ID and password at ${loginUrl}`,
      ] : [
        trial ? "Your application is awaiting review. No payment is required."
          : "Complete your subscription payment. Your application will then be reviewed.",
        "We will email you when your account is approved. Sign in with your Cooperative ID and the password you chose.",
      ]),
    ],
  });
}
export async function sendRegistrationDecision(
  org: any,
  approve: boolean,
  notes: string,
  refundReviewRequired = false,
  attempt?: string,
) {
  try {
    const email = await primaryRegistrationEmail(org.id);
    if (!email) return false;
    const title = approve
      ? "CoovantaOS registration approved"
      : "CoovantaOS registration decision";
    const loginUrl = approve ? await cooperativePortalUrl(org.id,"/auth/login") : "";
    const paragraphs = [
      org.name,
      `Cooperative ID: ${org.cooperative_id}`,
      approve
        ? "Your background review is complete and your cooperative has been approved. Your subscription term begins now."
        : "Your cooperative application was not approved. " + notes,
      approve
        ? `Sign in with your Cooperative ID and password: ${loginUrl}`
        : refundReviewRequired
          ? "Your payment requires a separate refund review. No automatic refund has been issued."
          : "Contact CoovantaOS support if you need help with this decision.",
    ];
    const html = registrationEmail(
      approve ? "Your account is ready" : "Application update",
      `<p>${escape(org.name)}</p><p>${escape(paragraphs[2])}</p><p>Cooperative ID: <strong>${escape(org.cooperative_id)}</strong></p>${approve ? `<p><a href="${loginUrl}">Sign in to CoovantaOS</a></p>` : `<p>${escape(paragraphs[3])}</p>`}`,
    );
    return await sendTrackedNotification({
      key: `registration.${approve ? "approved" : "rejected"}:${org.id}:${(approve ? org.approved_at : org.rejected_at) || "recorded"}${attempt ? ":resend:" + attempt : ""}`,
      event: approve ? "registration.approved" : "registration.rejected",
      org: org.id,
      email,
      title,
      paragraphs,
      html,
    });
  } catch {
    console.error("Registration decision email unavailable");
    return false;
  }
}

export async function primaryRegistrationEmail(orgId: string) {
  const { data: owners, error } = await createAdminClient()
    .from("organization_admins")
    .select("email,is_primary")
    .eq("organization_id", orgId)
    .eq("status", "active")
    .order("is_primary", { ascending: false, nullsFirst: false })
    .limit(3);
  if (error || !owners?.length) return null;
  const primary = owners.filter((row) => row.is_primary === true),
    owner =
      primary.length === 1
        ? primary[0]
        : owners.length === 1
          ? owners[0]
          : null;
  return owner?.email || null;
}
