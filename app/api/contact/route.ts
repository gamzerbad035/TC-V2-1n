import { mailboxes, channels } from "@/lib/platform-contact";
import { z } from "zod";
import { allowAuthRequest, tokenHash } from "@/lib/auth-actions";
import { guardTurnstile } from "@/lib/turnstile";
import { createAdminClient } from "@/lib/supabase/server";
import { sendEmail } from "@/lib/email";
import { brandedMail } from "@/lib/email-brand";
import { notifyTeam } from "@/lib/website-enquiry";

const line = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .regex(/^[^\x00-\x1f\x7f]*$/);
const schema = z.object({
  requestId: z.string().uuid(),
  channel: z.enum(channels).default("enquiry"),
  firstName: line(60).min(1),
  lastName: line(60).min(1),
  email: z.string().trim().toLowerCase().email().max(254),
  phone: line(32).default(""),
  cooperative: line(120).default(""),
  subject: line(120).min(1),
  message: z
    .string()
    .trim()
    .min(1)
    .max(1000)
    .regex(/^[^\x00]*$/),
});
const fail = (error: string, status = 400) =>
  Response.json({ error }, { status });
export async function POST(req: Request) {
  try {
    if (
      !req.headers.get("content-type")?.startsWith("application/json") ||
      Number(req.headers.get("content-length")) > 16000
    )
      return fail("Invalid request.");
    const body = await req.json().catch(() => null);
    const parsed = schema.safeParse(body);
    if (!parsed.success)
      return fail(
        "Check your name, email, subject and message. Messages can contain up to 1,000 characters.",
      );
    const blocked = await guardTurnstile(req, body.turnstileToken, "contact");
    if (blocked) return blocked;
    const data = parsed.data;
    const { email, subject, channel } = data;
    const mailbox = mailboxes[channel];
    const ip =
      process.env.VERCEL === "1"
        ? req.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim()
        : null;
    if (
      (ip && !(await allowAuthRequest("contact-ip:" + ip, 12))) ||
      !(await allowAuthRequest("contact:" + email, 3))
    )
      return fail("Please wait before sending another message.", 429);

    const details =
      [
        "Contact form · Email unverified",
        "Name: " + data.firstName + " " + data.lastName,
        data.phone && "Phone: " + data.phone,
        data.cooperative && "Cooperative: " + data.cooperative,
        "Subject: " + subject,
      ]
        .filter(Boolean)
        .join("\n") +
      "\n\n" +
      data.message;
    const key = tokenHash(JSON.stringify(data));
    const sent = await notifyTeam(email, details, key, subject, channel);
    if (!sent.success)
      return fail(
        `We couldn’t send your message. Please retry or email ${mailbox.email}.`,
        503,
      );

    // Retries of the same submission should not create duplicate inbox entries.
    const id = key
      .slice(0, 32)
      .replace(/^(.{8})(.{4}).(.{3}).(.{3})(.{12})$/, "$1-$2-8$3-8$4-$5");
    const receipt = `Thanks for contacting CoovantaOS. Your message has reached our team at ${mailbox.email}. We usually respond within 24 hours. You can reply to this email to add details. Please keep passwords, PINs and verification codes private.`;
    // Neither secondary action should prompt a second submission after provider acceptance.
    const [saved, ack] = await Promise.allSettled([
      Promise.resolve().then(() =>
        createAdminClient()
          .from("website_enquiries")
          .upsert(
            { id, email, channel, message: details },
            { onConflict: "id", ignoreDuplicates: true },
          ),
      ),
      sendEmail({
        to: email,
        channel,
        subject:
          channel === "support"
            ? "We received your CoovantaOS support request"
            : "Thanks for contacting CoovantaOS",
        text: receipt,
        html: brandedMail(
          "Thanks for getting in touch",
          "<p>" + receipt + "</p>",
        ),
        idempotencyKey: "receipt-" + key,
      }),
    ]);
    if (saved.status === "rejected" || saved.value.error)
      console.error("Contact inbox copy unavailable");
    if (ack.status === "rejected" || !ack.value.success)
      console.error("Contact receipt unavailable");
    return Response.json({ ok: true });
  } catch {
    return fail(
      "We couldn’t confirm your message was sent. Please try again.",
      503,
    );
  }
}
