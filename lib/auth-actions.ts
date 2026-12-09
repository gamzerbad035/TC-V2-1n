import { memberAccountActionUrl } from "@/lib/cooperative-portal-url";
import { createHash, randomBytes } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/server";
import { sendEmail, emailTemplates } from "@/lib/email";
import { siteUrl } from "@/lib/auth-input";
export const tokenHash = (token: string) =>
  createHash("sha256").update(token).digest("hex");
export async function sendMemberAction(
  member: {
    id: string;
    email: string;
    full_name?: string;
    auth_version?: number;
  },
  purpose: "verify" | "reset",
  setup?: { cooperativeName: string; memberId: string },
) {
  const token = randomBytes(32).toString("hex");
  const admin = createAdminClient();
  const { error } = await admin.from("auth_action_tokens").insert({
    token_hash: tokenHash(token),
    member_id: member.id,
    email: member.email,
    purpose,
    auth_version: member.auth_version || 0,
    expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  });
  if (error) throw new Error("Could not prepare email");
  const link = await memberAccountActionUrl(member.id, `/member/account-action?token=${token}&purpose=${purpose}${setup ? "&setup=1" : ""}`);
  const content = setup
    ? {
        subject: "Set up your CoovantaOS member account",
        text: `${setup.cooperativeName} has created your CoovantaOS account. Your membership is approved. Member ID: ${setup.memberId}. Choose your password and confirm your email: ${link} . This link expires in one hour and can be used once. If you did not expect this invitation, contact your cooperative.`,
        html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:32px;color:#172033"><h1 style="color:#0055E7;font-size:24px">Welcome to CoovantaOS</h1><p>${escapeEmail(setup.cooperativeName)} has created your member account. Your membership is approved.</p><p><strong>Member ID:</strong> ${escapeEmail(setup.memberId)}</p><p>Choose your password to confirm your email and finish setting up your account.</p><p style="margin:28px 0"><a style="background:#0055E7;color:white;padding:14px 22px;border-radius:8px;text-decoration:none" href="${link}">Set up my account</a></p><p>This secure link expires in one hour and can be used once. If it expires, request a new verification email from the member sign-in page.</p><p>If you were not expecting this invitation, contact your cooperative. Never share your password or verification links.</p></div>`,
      }
    : purpose === "reset"
      ? emailTemplates.passwordReset({
          name: member.full_name || "Member",
          resetLink: link,
          expiresIn: "1 hour",
        })
      : {
          subject: "Verify your CoovantaOS email",
          html: `<p>Confirm your email address to continue your CoovantaOS registration.</p><p><a href="${link}">Verify email address</a></p><p>This link expires in 1 hour. If you did not register, ignore this email.</p>`,
        };
  const result = await sendEmail({ to: member.email, ...content });
  if (!result.success) {
    await admin
      .from("auth_action_tokens")
      .delete()
      .eq("token_hash", tokenHash(token));
    throw new Error("Email delivery failed. Please request another link.");
  }
  return { messageId: result.messageId };
}
export async function allowAuthRequest(key: string, limit = 5) {
  const { data, error } = await createAdminClient().rpc(
    "take_auth_rate_limit",
    {
      bucket_key: tokenHash(key),
      max_requests: limit,
    },
  );
  if (error) throw new Error("Authentication service unavailable");
  return data === true;
}

function escapeEmail(value: string) {
  return value.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
}

