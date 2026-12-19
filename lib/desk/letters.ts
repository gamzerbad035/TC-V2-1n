import { createAdminClient } from "@/lib/supabase/server";
import { allowAuthRequest } from "@/lib/auth-actions";
import { mailbox } from "@/lib/inbox-receipt";
import { mailboxes, type ContactChannel } from "@/lib/platform-contact";
import { sendEmail } from "@/lib/email";
import { escapeMail } from "@/lib/email-brand";
import { ticketRef, type Right } from "./policy";
import { audit, fail, json } from "./server";

type Ticket = {
  id: number;
  mailbox: ContactChannel;
  customer: string;
  status: string;
  assignee: string | null;
  updated_at: string;
  subject: string;
  last_incoming: string;
};
type Letter = {
  id: string;
  direction: "in" | "out";
  body: string | null;
  inbox_id: string;
  thread_id: string;
  email_id: string;
  created_at: string;
  author: string | null;
  delivery: string | null;
};
const clean = (s: string) => s.replaceAll("\0", "").trim().slice(0, 100000);
function textOnly(html: string) {
  return html
    .slice(0, 300000)
    .replace(/<(script|style|head)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<\/?(p|br|li|div)\b[^>]*>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/gi, "&")
    .replace(/\n{3,}/g, "\n\n");
}
// Only signed provider IDs from the ticket record can select an email. Never load remote images or render email HTML.
export async function readLetter(row: Letter, t: Ticket) {
  const key = process.env.RESEND_TICKET_API_KEY?.trim();
  if (!key) return null;
  try {
    const path = [
      row.inbox_id,
      "threads",
      row.thread_id,
      "emails",
      row.email_id,
    ]
      .map(encodeURIComponent)
      .join("/");
    const r = await fetch("https://api.resend.com/inboxes/" + path, {
      headers: { Authorization: "Bearer " + key },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(4500),
    });
    if (!r.ok) {
      console.warn("Ticket email unavailable", r.status);
      return null;
    }
    const m = await r.json();
    if (
      m.id !== row.email_id ||
      m.direction !== "inbound" ||
      mailbox(m.from) !== t.customer ||
      !m.to.some((v: string) => mailbox(v) === mailboxes[t.mailbox].email)
    )
      return null;
    const content =
      clean(m.text || "") ||
      clean(textOnly(m.html || "")) ||
      "(No message text)";
    return (
      content +
      (m.attachments?.length
        ? "\n\nAttachments in Resend · " + m.attachments.length
        : "")
    );
  } catch {
    return null;
  }
}

export async function history(t: Ticket, before: string | null) {
  const db = createAdminClient();
  let q = db
    .from("desk_letters")
    .select(
      "id,direction,body,author,delivery,created_at,inbox_id,thread_id,email_id",
    )
    .eq("ticket", t.id)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(31);
  if (before) q = q.lt("created_at", before);
  const { data, error } = await q;
  if (error) throw Error();
  const rows: Letter[] = data.slice(0, 30);
  // Bound provider calls per request. Store plain text for the shared history.
  for (const row of rows
    .filter((m) => m.direction === "in" && !m.body)
    .slice(0, 3)) {
    row.body = await readLetter(row, t);
    if (row.body)
      await db
        .from("desk_letters")
        .update({ body: row.body })
        .eq("id", row.id)
        .eq("ticket", t.id);
  }
  return {
    letters: rows
      .map(({ id, body, author, delivery, direction, created_at }) => ({
        id,
        body,
        author,
        delivery,
        direction,
        created_at,
      }))
      .reverse(),
    older: data.length > 30 ? rows.at(-1)?.created_at : null,
  };
}

export async function reply(
  t: Ticket,
  a: { id: string; name: string; permissions: Right[] },
  owner: boolean,
  version: string,
  body: string,
) {
  if (
    !t.mailbox ||
    !a.permissions.includes("email_reply") ||
    (!owner && (a.id !== t.assignee || t.status === "Escalated"))
  )
    return fail();
  if (["Resolved", "Closed"].includes(t.status) || t.updated_at !== version)
    return fail("Refresh or reopen this ticket before replying.", 409);
  if (!(await allowAuthRequest("desk-send:" + a.id, 40)))
    return fail("Try again later.", 429);
  const db = createAdminClient();
  const { data: m, error } = await db
    .from("desk_letters")
    .select("message_id")
    .eq("ticket", t.id)
    .eq("direction", "in")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error || !m) throw Error();
  const reserved = await db.rpc("desk_reserve_reply", {
    p_ticket: t.id,
    p_version: version,
    p_body: body,
    p_author: a.name,
  });
  if (reserved.error) throw Error();
  const id = reserved.data;
  if (!id)
    return fail("Someone updated this ticket. Refresh before replying.", 409);
  const ref = ticketRef(t.id);
  const sent = await sendEmail({
    channel: t.mailbox,
    to: t.customer,
    threadId: m.message_id || undefined,
    subject:
      "Re: [" +
      ref +
      "] " +
      t.subject.replace(/^(?:re:\s*)?(?:\[COO-\d+\]\s*)?/i, ""),
    text: body + "\n\nTicket " + ref,
    html:
      '<p style="white-space:pre-wrap">' +
      escapeMail(body) +
      "</p><p>Ticket " +
      ref +
      "</p>",
    idempotencyKey: "ticket-" + id,
  });
  const saved = await db
    .from("desk_letters")
    .update({ delivery: sent.success ? "accepted" : "unconfirmed" })
    .eq("id", id);
  if (saved.error)
    return fail(
      "Check Resend before retrying. Delivery status could not be saved.",
      502,
    );
  await audit(
    a,
    sent.success ? "Email reply accepted" : "Email reply unconfirmed",
    t.id,
  );
  if (!sent.success)
    return fail("Delivery unconfirmed. Check Resend before retrying.", 502);
  await db
    .from("desk_tickets")
    .update({
      status: "Awaiting customer",
      updated_at: new Date().toISOString(),
    })
    .eq("id", t.id)
    .eq("last_incoming", t.last_incoming)
    .eq("status", t.status);
  return json({ ok: true });
}
