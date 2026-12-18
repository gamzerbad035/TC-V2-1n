import { Resend } from "resend";
import { z } from "zod";
import { sendEmail } from "@/lib/email";
import { escapeMail } from "@/lib/email-brand";
import { allowAuthRequest } from "@/lib/auth-actions";
import { createAdminClient } from "@/lib/supabase/server";
import { mailboxes } from "@/lib/platform-contact";
import { json, fail, audit } from "./server";
import type { Right } from "./policy";
type Channel = "support" | "enquiry";
type Mail = {
  to: string[];
  from: string;
  subject: string;
  reply_to: string[] | null;
  id: string;
  created_at: string;
};
function address(raw: string) {
  const email = raw.trim().match(/^[^<>\r\n]*<([^<>]+)>$/)?.[1] || raw.trim();
  return z.string().email().safeParse(email).success ? email.toLowerCase() : "";
}
export function belongs(m: Mail, c: Channel) {
  return (
    m.to.length === 1 &&
    address(m.to[0]) === mailboxes[c].email &&
    !(
      address(m.from) === "notifications@coovantaos.com.ng" &&
      m.subject.startsWith("[Website]")
    )
  );
}
const providerError = () =>
  fail(
    "Resend could not load received email. Ask the owner to check receiving access. Website messages remain available.",
    503,
  );
export async function mailWork(
  req: Request,
  a: { id: string; name: string; permissions: Right[] },
) {
  const p = new URL(req.url).searchParams,
    c = p.get("channel"),
    id = p.get("id"),
    web = p.get("source") === "website",
    db = createAdminClient();
  if ((c !== "support" && c !== "enquiry") || !a.permissions.includes(c))
    return fail();
  if (id && !z.string().uuid().safeParse(id).success) return fail();
  const post = req.method === "POST";
  if (post && (!id || !a.permissions.includes("email_reply"))) return fail();
  const receivingKey = process.env.RESEND_RECEIVING_API_KEY?.trim();
  if (!web && !receivingKey)
    return fail("Direct email is managed in Resend.", 409);
  const inbox = () => new Resend(receivingKey).emails.receiving;
  if (!id) {
    if (web) {
      const offset = Number(p.get("offset") || 0);
      if (!Number.isSafeInteger(offset) || offset < 0) return fail();
      const r = await db
        .from("website_enquiries")
        .select("id,email,created_at,resolved", { count: "exact" })
        .eq("channel", c)
        .order("created_at", { ascending: false })
        .range(offset, offset + 29);
      if (r.error) throw Error();
      return json({
        items: r.data.map((x) => ({
          ...x,
          subject: x.resolved ? "Website · Resolved" : "Website message",
        })),
        more: offset + 30 < (r.count || 0),
      });
    }

    const after = p.get("after");
    if (after && !z.string().uuid().safeParse(after).success) return fail();
    const { data, error } = await inbox().list({
      limit: 100,
      ...(after ? { after } : {}),
    });
    if (error || !data) return providerError();
    const rows = data.data.filter((m) => belongs(m, c));
    return json({
      items: rows.map((m) => ({
        id: m.id,
        subject: m.subject,
        email: address(m.from),
        created_at: m.created_at,
      })),
      after: data.has_more ? data.data.at(-1)?.id : null,
    });
  }
  let email = "",
    subject = "",
    message = "",
    threadId: string | undefined;
  if (web) {
    const r = await db
      .from("website_enquiries")
      .select("email,message")
      .eq("channel", c)
      .eq("id", id)
      .maybeSingle();
    if (!r.data) return fail();
    email = address(r.data.email);
    message = r.data.message;
    subject = "Your CoovantaOS request";
  } else {
    const { data: m, error } = await inbox().get(id);
    if (error || !m) return providerError();
    if (!belongs(m, c)) return fail();
    email = address(m.reply_to?.[0] || m.from);
    subject =
      m.subject.replace(/[\r\n]/g, " ").slice(0, 180) || "CoovantaOS enquiry";
    message =
      m.text?.trim() ||
      m.html
        ?.replace(/<[^>]*>/g, " ")
        .replace(/\s+/g, " ")
        .trim() ||
      "No text available.";
    if (/^<?[^\s<>]+@[^\s<>]+>?$/.test(m.message_id)) threadId = m.message_id;
  }
  if (!post) {
    const prior = await db
      .from("desk_mail_replies")
      .select("name,body,status,created_at")
      .eq("source_id", id)
      .maybeSingle();
    if (prior.error) throw Error();
    return json({
      subject,
      email,
      message: message.slice(0, 20000),
      reply: prior.data,
    });
  }
  const d = z
    .object({ body: z.string().trim().min(1).max(4000) })
    .safeParse(await req.json().catch(() => null));
  if (
    !d.success ||
    !email ||
    Object.values(mailboxes).some((m) => m.email === email)
  )
    return fail("A customer address and message are required.", 400);
  if (!(await allowAuthRequest("desk-send:" + a.id, 40)))
    return fail("Try again later.", 429);
  const reserved = await db
    .from("desk_mail_replies")
    .insert({ source_id: id, officer: a.id, name: a.name, body: d.data.body });
  if (reserved.error)
    return fail(
      "This message may already have a reply. Refresh to check.",
      409,
    );
  const sent = await sendEmail({
    to: email,
    channel: c,
    subject: /^re:/i.test(subject) ? subject : "Re: " + subject,
    threadId,
    text: d.data.body,
    html: '<p style="white-space:pre-wrap">' + escapeMail(d.data.body) + "</p>",
    idempotencyKey: "desk-" + id,
  });
  await db
    .from("desk_mail_replies")
    .update({ status: sent.success ? "accepted" : "unconfirmed" })
    .eq("source_id", id);
  await audit(
    a,
    "Email · " + c + (sent.success ? " accepted" : " unconfirmed"),
    id,
  );
  if (!sent.success)
    return fail(
      "Delivery unconfirmed. Have the owner check Resend before retrying.",
      502,
    );
  if (web)
    await db.from("website_enquiries").update({ resolved: true }).eq("id", id);
  return json({ ok: true });
}
