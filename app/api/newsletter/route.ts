import { randomBytes } from "node:crypto";
import { z } from "zod";
import { allowAuthRequest, tokenHash } from "@/lib/auth-actions";
import { guardTurnstile } from "@/lib/turnstile";
import { siteUrl } from "@/lib/auth-input";
import { createAdminClient } from "@/lib/supabase/server";
import { notifyTeam } from "@/lib/website-enquiry";
import { sendEmail } from "@/lib/email";
import { brandedMail, mailButton, escapeMail } from "@/lib/email-brand";
const fail = (error: string, status = 400) =>
  Response.json({ error }, { status });
const input = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  subscribe: z.boolean(),
  message: z.string().trim().max(1500).default(""),
});
export async function POST(req: Request) {
  try {
    if (
      !req.headers.get("content-type")?.startsWith("application/json") ||
      Number(req.headers.get("content-length")) > 12000
    )
      return fail("Invalid request.");
    const body = await req.json();
    const db = createAdminClient();
    if (body.action === "confirm") {
      if (typeof body.token !== "string" || !/^[a-f0-9]{64}$/.test(body.token))
        return fail("Invalid confirmation link.");
      // The confirmation RPC consumes this record. Only the winning request may notify the team.
      const hash = tokenHash(body.token);
      const pending = await db
        .from("newsletter_requests")
        .select("email,message")
        .eq("token_hash", hash)
        .maybeSingle();
      if (pending.error) throw pending.error;
      const result = await db.rpc("confirm_newsletter_request", {
        p_hash: hash,
      });
      if (result.error) throw result.error;
      if (!result.data)
        return fail(
          "This link has expired or has already been used. You can request a new link on the homepage.",
        );
      if (result.data.enquiry && pending.data?.message) {
        const delivery = await notifyTeam(
          pending.data.email,
          pending.data.message,
          hash,
        ).catch(() => null);
        if (!delivery?.success)
          console.error(
            "Confirmed enquiry saved but email notification unavailable",
          );
      }
      return Response.json(result.data);
    }
    const parsed = input.safeParse(body);
    if (!parsed.success)
      return fail(
        "Check your email and keep your message within 1,500 characters.",
      );
    const { email, subscribe, message } = parsed.data;
    if (!subscribe && !message)
      return fail("Enter a question or choose to subscribe.");
    const blocked = await guardTurnstile(
      req,
      body.turnstileToken,
      "newsletter",
    );
    if (blocked) return blocked;
    const ip =
      process.env.VERCEL === "1"
        ? req.headers.get("x-vercel-forwarded-for")?.split(",")[0]
        : null;
    if (
      (ip && !(await allowAuthRequest("newsletter-ip:" + ip, 15))) ||
      !(await allowAuthRequest("newsletter:" + email, 3))
    )
      return fail("Please wait before requesting another email.", 429);
    const token = randomBytes(32).toString("hex"),
      hash = tokenHash(token);
    const url = siteUrl() + "/newsletter/confirm#" + token;
    const subject = subscribe
      ? message
        ? "Confirm your enquiry and newsletter subscription"
        : "Confirm your newsletter subscription"
      : "Confirm your enquiry";
    const instructions = subscribe
      ? "Confirm to receive CoovantaOS newsletters and product updates. You can unsubscribe in any issue."
      : "Confirm to send your enquiry to our team. This will not subscribe you to marketing emails.";
    const note =
      "This link is valid for 24 hours. If you did not make this request, ignore this email.";
    const html = brandedMail(
      subject,
      "<p>" +
        instructions +
        "</p>" +
        (message
          ? '<p style="white-space:pre-wrap;background:#eff5ff;padding:14px"><strong>Your enquiry</strong><br>' +
            escapeMail(message) +
            "</p>"
          : "") +
        mailButton("Confirm email address", url) +
        "<p>" +
        note +
        "</p>",
    );
    const { error } = await db
      .from("newsletter_requests")
      .insert({ email, token_hash: hash, subscribe, message: message || null });
    if (error) throw error;
    const result = await sendEmail({
      to: email,
      ...(message ? {channel: "enquiry" as const} : {}),
      subject,
      html,
      text: [instructions, message, url, note].filter(Boolean).join("\n\n"),
    });
    if (!result.success) {
      await db.from("newsletter_requests").delete().eq("token_hash", hash);
      return fail(
        "We couldn’t send a confirmation. Please try again later.",
        503,
      );
    }
    return Response.json({ ok: true });
  } catch {
    return fail("Unable to process this request. Please try again.", 503);
  }
}
