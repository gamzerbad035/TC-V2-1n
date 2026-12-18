import { channels } from "@/lib/platform-contact";
import { z } from "zod";
import { sendEmail } from "@/lib/email";
import { escapeMail, brandedMail } from "@/lib/email-brand";
import { allowAuthRequest, tokenHash } from "@/lib/auth-actions";
import { siteUrl } from "@/lib/auth-input";
import { newsletterMail } from "@/lib/newsletter-mail";
import {
  platformActor,
  recordAdminEvent,
  consoleSettings,
} from "@/lib/console/server";
import { createAdminClient } from "@/lib/supabase/server";
const fail = (status = 503) =>
  Response.json({ error: "Contacts unavailable." }, { status });
export async function GET(req: Request) {
  try {
    if (!(await platformActor())) return fail(403);
    const q = new URL(req.url).searchParams,
      offset = Number(q.get("offset") || 0);
    if (!Number.isSafeInteger(offset) || offset < 0) return fail(400);
    const db = createAdminClient();
    const lookup =
      q.get("view") === "subscribers"
        ? db
            .from("newsletter_subscribers")
            .select("email,confirmed_at", { count: "exact" })
            .is("unsubscribed_at", null)
            .order("confirmed_at", { ascending: false })
            .order("email")
        : db
            .from("website_enquiries")
            .select("id,email,created_at,message,resolved,channel", { count: "exact" })
            .order("resolved")
            .order("created_at", { ascending: false })
            .order("id");
    const { error, data, count } = await lookup.range(offset, offset + 19);
    return error
      ? fail()
      : Response.json(
          { items: data, count },
          { headers: { "Cache-Control": "private,no-store" } },
        );
  } catch {
    return fail();
  }
}
const outgoing = z.object({
  requestId: z.string().uuid(),
  title: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .regex(/^[^\x00-\x1f\x7f]+$/),
  body: z.string().trim().min(1).max(5000),
  recipient: z.discriminatedUnion("kind", [
    z.object({
      kind: z.literal("subscriber"),
      email: z.string().trim().toLowerCase().email().max(254),
    }),
    z.object({ kind: z.literal("enquiry"), id: z.string().uuid() }),
  ]),
});
const reject = (error: string, status: number) =>
  Response.json({ error }, { status });
export async function POST(req: Request) {
  try {
    const actor = await platformActor();
    if (!actor) return fail(403);
    if (!req.headers.get("content-type")?.startsWith("application/json"))
      return fail(400);
    const payload = await req.json();
    if (payload.action === "email") {
      const parsed = outgoing.safeParse(payload);
      if (!parsed.success)
        return reject("Check the recipient, subject and message.", 400);
      const { recipient, title, body } = parsed.data;
      if (
        recipient.kind === "subscriber" &&
        !(await consoleSettings()).email_broadcasts_enabled
      )
        return reject("Email broadcasts are disabled.", 409);
      if (!(await allowAuthRequest("contact-send:" + actor.userId, 20)))
        return reject("Please wait before sending another email.", 429);
      const db = createAdminClient();
      const key = tokenHash(JSON.stringify([actor.userId, parsed.data]));
      let sent;
      if (recipient.kind === "subscriber") {
        const origin = siteUrl();
        const { data, error } = await db
          .from("newsletter_subscribers")
          .select("email,token")
          .eq("email", recipient.email)
          .is("unsubscribed_at", null)
          .maybeSingle();
        if (error) return fail();
        if (!data)
          return reject(
            "This address is no longer subscribed. Refresh your contacts.",
            409,
          );
        const mail = newsletterMail(
          { title, body },
          origin + "/unsubscribe?token=" + data.token,
        );
        sent = await sendEmail({
          to: data.email,
          subject: title,
          html: mail.html,
          text: mail.text,
          unsubscribeUrl: origin + "/api/unsubscribe?token=" + data.token,
          idempotencyKey: "direct-" + key,
        });
      } else {
        const { data, error } = await db
          .from("website_enquiries")
          .select("email,channel")
          .eq("id", recipient.id)
          .maybeSingle();
        if (error) return fail();
        if (!data) return reject("This enquiry is unavailable.", 409);
        sent = await sendEmail({
          to: data.email,
          channel: z.enum(channels).parse(data.channel),
          subject: title,
          text: body,
          html: brandedMail(
            title,
            '<p style="white-space:pre-wrap">' +
              escapeMail(body).replace(/\r?\n/g, "<br>") +
              "</p>",
          ),
          idempotencyKey: "reply-" + key,
        });
      }
      await recordAdminEvent(
        req,
        actor,
        "marketing.contact_email",
        sent.success ? "success" : "failure",
        { kind: recipient.kind, providerId: sent.messageId },
      );
      return sent.success
        ? Response.json({ ok: true })
        : reject("Email could not be sent. Please try again.", 503);
    }
    const { id, resolved } = payload;
    if (
      typeof resolved !== "boolean" ||
      typeof id !== "string" ||
      !/^[0-9a-f-]{36}$/i.test(id)
    )
      return fail(400);
    const { error } = await createAdminClient()
      .from("website_enquiries")
      .update({ resolved })
      .eq("id", id)
      .select("id")
      .single();
    if (error) return fail();
    await recordAdminEvent(req, actor, "marketing.enquiry", "success", {
      id,
      resolved,
    });
    return Response.json({ ok: true });
  } catch {
    return fail();
  }
}
