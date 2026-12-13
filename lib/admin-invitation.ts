import { cooperativePortalUrl } from "@/lib/cooperative-portal-url";
import { registrationEmail } from "@/lib/cooperative-registration-email";
import { createAdminClient } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/auth-input";
import { sendEmail, emailTemplates } from "@/lib/email";
/** Native one-time recovery links let invited administrators choose their own password. */
export async function sendAdminInvitation(
  email: string,
  org?: { id: string; cooperative_id: string },
) {
  const { data, error } = await createAdminClient().auth.admin.generateLink({
    type: "recovery",
    email,
  });
  if (error || !data.properties.hashed_token)
    throw new Error("Unable to generate invitation");
  const path = `/auth/confirm?type=recovery&token_hash=${encodeURIComponent(data.properties.hashed_token)}`;
  if (org) {
    if (!/^COOP[0-9]{8}$/.test(org.cooperative_id))
      throw Error("Unexpected cooperative ID");
    const [setup, login] = await Promise.all([
      cooperativePortalUrl(org.id, path),
      cooperativePortalUrl(org.id, "/auth/login"),
    ]);
    const result = await sendEmail({
      to: email,
      subject: "Your CoovantaOS cooperative is ready",
      html: registrationEmail(
        "Set up your cooperative account",
        `<p>Your Cooperative ID is <strong>${org.cooperative_id}</strong>.</p><p><a href="${setup.replaceAll("&", "&amp;")}">Choose your password</a> using this private, single-use link.</p><p>Use your Cooperative ID and password to sign in at <a href="${login}">${login}</a>. If the link expires, select Forgot password on that page.</p>`,
      ),
      text: `Your Cooperative ID is ${org.cooperative_id}. Choose your password using this single-use link: ${setup} . Sign in at ${login}`,
    });
    if (!result.success) throw Error("Invitation email delivery failed");
    return;
  }
  const resetLink = `${siteUrl()}${path}`;
  const content = emailTemplates.passwordReset({
    name: "Administrator",
    resetLink,
    expiresIn: "the period configured in your authentication settings",
  });
  const result = await sendEmail({
    to: email,
    ...content,
    subject: "Set up your CoovantaOS administrator account",
  });
  if (!result.success) throw new Error("Invitation email delivery failed");
}
