import { cooperativePortalUrl } from "@/lib/cooperative-portal-url";
import { createAdminClient } from "@/lib/supabase/server";
import { sendTrackedNotification } from "@/lib/notification-email";
import {
  registrationOpenedEmail,
  registrationEmail,
} from "@/lib/cooperative-registration-email";

const escape = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
export async function sendRegistrationOpened(
  org: {
    id: string;
    name: string;
    cooperative_id: string;
    status?: string;
    portal_subdomain?: string;
  },
  email: string,
  trial: boolean,
  attempt?: string,
) {
  // Paid applications are sent exclusively from the verified invoice path.
  if (!trial) return false;
  const loginUrl =
    org.status === "active" && org.portal_subdomain
      ? `https://${org.portal_subdomain}.coovantaos.com.ng/login`
      : undefined;
  return deliverRegistration(org, email, true, attempt, loginUrl);
}

async function deliverRegistration(
  org: { id: string; name: string; cooperative_id: string },
  email: string,
  trial: boolean,
  attempt?: string,
  loginUrl?: string,
  mode?: "test" | "live",
) {
  const template = registrationOpenedEmail(
    org.name,
    org.cooperative_id,
    trial,
    loginUrl,
    mode === "test",
  );
  const event = trial ? "registration.opened" : "registration.submitted";
  return sendTrackedNotification({
    key: `${event}:${org.id}${mode ? ":" + mode : ""}${attempt ? ":resend:" + attempt : ""}`,
    event,
    org: org.id,
    email,
    title: template.subject,
    html: template.html,
    paragraphs: template.paragraphs,
  });
}

// Both the Paystack webhook and browser return can reach this code. Use the
// same delivery key and re-check the saved plan, payment and recipient for resends.
export async function sendConfirmedRegistration(
  orgId: string,
  attempt?: string,
) {
  const db = createAdminClient();
  const mode = process.env.PAYSTACK_SECRET_KEY?.startsWith("sk_test_")
    ? "test"
    : "live";
  const { data: org, error } = await db
    .from("organizations")
    .select("id,name,cooperative_id,subscription_plan,status")
    .eq("id", orgId)
    .maybeSingle();
  if (error) throw error;
  if (!org || org.status !== "pending" || org.subscription_plan === "trial")
    return null;
  const invoice = await db
    .from("cooperative_subscription_invoices")
    .select("id")
    .eq("organization_id", orgId)
    .eq("purpose", "registration")
    .eq("target_plan", org.subscription_plan)
    .eq("mode", mode)
    .eq("status", mode === "test" ? "test" : "completed")
    .not("paid_at", "is", null)
    .not("provider_id", "is", null)
    .limit(1)
    .maybeSingle();
  if (invoice.error) throw invoice.error;
  if (!invoice.data) return null;
  const email = await primaryRegistrationEmail(org.id);
  return email
    ? deliverRegistration(org, email, false, attempt, undefined, mode)
    : false;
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
    const loginUrl = approve
      ? await cooperativePortalUrl(org.id, "/auth/login")
      : "";
    const paragraphs = [
      org.name,
      `Cooperative ID: ${org.cooperative_id}`,
      approve
        ? org.existingTerm
          ? "Your cooperative has been approved. Your subscription dates remain unchanged."
          : "Your background review is complete and your cooperative has been approved. Your subscription term begins now."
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
