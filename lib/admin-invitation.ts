import { createAdminClient } from "@/lib/supabase/server"
import { siteUrl } from "@/lib/auth-input"
import { sendEmail, emailTemplates } from "@/lib/email"
/** Native one-time recovery links let invited administrators choose their own password. */
export async function sendAdminInvitation(email: string) {
  const { data, error } = await createAdminClient().auth.admin.generateLink({ type: "recovery", email })
  if (error || !data.properties.hashed_token) throw new Error("Unable to generate invitation")
  const resetLink = `${siteUrl()}/auth/confirm?type=recovery&token_hash=${encodeURIComponent(data.properties.hashed_token)}`
  const content = emailTemplates.passwordReset({
    name: "Administrator",
    resetLink,
    expiresIn: "the period configured in your authentication settings",
  })
  const result = await sendEmail({
    to: email,
    ...content,
    subject: "Set up your CoovantaOS administrator account",
  })
  if (!result.success) throw new Error("Invitation email delivery failed")
}
