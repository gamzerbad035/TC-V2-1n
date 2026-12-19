import { brandedMail } from "./email-brand";
import { cooperativePortalUrl } from "@/lib/cooperative-portal-url";
import { createAdminClient } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/auth-input";
import { sendEmail } from "@/lib/email";
import { assignedDuties, dutyLabel } from "@/lib/staff-permissions";
export async function staffInvitationLink(email: string) {
  const auth = createAdminClient().auth.admin;
  let result = await auth.generateLink({ type: "recovery", email });
  if (result.error) result = await auth.generateLink({ type: "invite", email });
  if (result.error || !result.data.user || !result.data.properties.hashed_token)
    throw Error("Account setup could not be prepared.");
  return {
    userId: result.data.user.id,
    hash: result.data.properties.hashed_token,
    type: result.data.properties.verification_type,
  };
}
function escape(value: string) {
  return value.replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ]!,
  );
}
export async function deliverStaffInvitation(
  email: string,
  link: Awaited<ReturnType<typeof staffInvitationLink>>,
  context: { organizationId: string; role: string; duties?: unknown },
) {
  const { data: org, error } = await createAdminClient()
    .from("organizations")
    .select("name,cooperative_id")
    .eq("id", context.organizationId)
    .single();
  if (error || !org) throw Error("Cooperative invitation details unavailable.");
  const resetLink = await cooperativePortalUrl(
    context.organizationId,
    `/staff/setup?type=${encodeURIComponent(link.type)}&token_hash=${encodeURIComponent(link.hash)}`,
  );
  const loginLink = await cooperativePortalUrl(
    context.organizationId,
    "/staff/login",
  );
  const role =
    dutyLabel(assignedDuties(context.role, context.duties)) || "Staff member";
  const html = brandedMail(
    "Your staff workspace is ready",
    `<p>You have been given staff access to <strong>${escape(org.name)}</strong>.</p><div style="background:#eff5ff;padding:18px;border-radius:12px"><p>Cooperative ID: <strong>${escape(org.cooperative_id)}</strong></p><p>Staff email: ${escape(email)}</p><p>Responsibility: ${escape(role)}</p></div><p style="line-height:1.7">Choose your own password using the personal setup link below. If you already use this email for CoovantaOS, the new password applies to that login. Never forward this message or share your password.</p><p><a href="${escape(resetLink)}" style="display:inline-block;background:#0055E7;color:white;padding:14px 22px;border-radius:8px;text-decoration:none">Set up my staff account</a></p><p style="font-size:13px;line-height:1.7">The setup link can be used once and expires according to the authentication settings. Ask your cooperative owner for a fresh email if it expires. After setup, sign in with the Cooperative ID above, your email and password.</p><p><a href="${escape(loginLink)}">Open staff sign-in</a></p><p style="font-size:12px;color:#64748b">If you did not expect this invitation, do not continue. Contact your cooperative directly.</p>`,
  );
  const result = await sendEmail({
    to: email,
    html,
    subject: "Set up your CoovantaOS staff access",
  });
  return result.success;
}
