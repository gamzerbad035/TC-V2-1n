import { staffOwner } from "@/lib/staff-owner";
import { createAdminClient } from "@/lib/supabase/server";
import { hasSameRequestOrigin } from "@/lib/request-origin";
import { enrolment, blocked, reply } from "@/lib/enrolment";
import { cooperativePortalUrl } from "@/lib/cooperative-portal-url";
import { allowAuthRequest, tokenHash } from "@/lib/auth-actions";
import { sendEmail } from "@/lib/email";
import { escapeMail } from "@/lib/email-brand";
import { z } from "zod";
export async function POST(req: Request) {
  if (
    !req.headers.get("origin") ||
    !hasSameRequestOrigin(req) ||
    process.env.VERCEL_ENV === "preview"
  )
    return reply({ error: "Use your cooperative portal." }, 403);
  const owner = await staffOwner(),
    body = await req.json().catch(() => null);
  if (!owner || body?.org !== owner.organizationId)
    return reply({ error: "Only an owner can invite members." }, 403);
  const addresses = z
    .array(z.string().trim().email().max(254).toLowerCase())
    .min(1)
    .max(20)
    .safeParse(body.emails);
  if (!addresses.success || body.confirm !== true)
    return reply(
      { error: "Review up to 20 valid email addresses first." },
      400,
    );
  if (!(await enrolment(owner.organizationId))?.ready)
    return reply({ error: blocked }, 409);
  if (!(await allowAuthRequest("member-invites:" + owner.organizationId, 5)))
    return reply({ error: "Invitation limit reached. Please try later." }, 429);
  const { data } = await createAdminClient()
    .from("organizations")
    .select("name,member_registration_id")
    .eq("id", owner.organizationId)
    .single();
  if (!data?.member_registration_id)
    return reply({ error: "Registration link unavailable." }, 409);
  const url = await cooperativePortalUrl(
    owner.organizationId,
    "/member/signup?reg_id=" + encodeURIComponent(data.member_registration_id),
  );
  const html =
    "<p>" +
    escapeMail(data.name) +
    ' invites you to apply for membership. Prepare one recent headshot, photo ID, BVN, bank and next of kin details. You will need access to your email and phone.</p><p><a href="' +
    escapeMail(url) +
    '">Complete your application</a></p><p>Submit your details only through the secure form. Never send credentials by email. If you did not expect this invitation, you can ignore it.</p>';
  const failed: string[] = [];
  for (const to of new Set(addresses.data)) {
    const key = tokenHash(owner.organizationId + ":" + to);
    try {
      if (
        !(await allowAuthRequest("member-invite:" + key, 2)) ||
        !(
          await sendEmail({
            to,
            subject: "Invitation to apply for cooperative membership",
            html,
            idempotencyKey:
              "invite-" + key + "-" + Math.floor(Date.now() / 600000),
          })
        ).success
      )
        failed.push(to);
    } catch {
      failed.push(to);
    }
  }
  return reply({ failed });
}
