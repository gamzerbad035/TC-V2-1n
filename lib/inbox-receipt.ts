import { ticketRef } from "./desk/policy";
import { createHash } from "node:crypto";
import { z } from "zod";
import { channels, mailboxes, type ContactChannel } from "./platform-contact";
import { brandedMail, escapeMail } from "./email-brand";

const event = z.object({
  type: z.enum(["inbox.thread.created", "inbox.email.received"]),
  created_at: z.string().datetime({ offset: true }),
  data: z.object({
    inbox_id: z.string().uuid(),
    email_id: z.string().uuid().optional(),
    thread_id: z.string().uuid(),
    thread: z.object({ folder: z.literal("inbox") }),
    email: z.object({
      id: z.string().uuid(),
      direction: z.literal("inbound"),
      from: z.string().max(512),
      to: z.array(z.string().max(512)).min(1),
      subject: z.string().nullish(),
      message_id: z.string().nullish(),
      received_at: z.string().datetime({ offset: true }).nullish(),
    }),
  }),
});

// The webhook carries display names. Only use a single, validated address.
// Never echo the subject, display name or customer-supplied HTML in a receipt.
export function mailbox(value: string) {
  if (/[\r\n\0]/.test(value)) return "";
  const raw = value.trim();
  const email = (raw.match(/^[^<>]*<([^<>]+)>$/)?.[1] || raw)
    .trim()
    .toLowerCase();
  return z.string().max(254).email().safeParse(email).success ? email : "";
}
const subjects = {
  support: "We received your CoovantaOS support request",
  enquiry: "Thank you for your CoovantaOS enquiry",
  info: "Thank you for contacting CoovantaOS",
};
const messages = {
  support:
    "Your email has reached CoovantaOS Support. A support officer will review your request and reply by email.",
  enquiry:
    "Thank you for your interest in CoovantaOS. Our team has received your enquiry and will get back to you by email.",
  info: "Thank you for writing to CoovantaOS. We’ve received your message and will direct it to the right person on our team.",
};
export function receipt(channel: ContactChannel, ticket: number) {
  const paragraphs = [
    messages[channel],
    "Your ticket ID is " +
      ticketRef(ticket) +
      ". Please keep this reference for follow-up.",
    "We usually respond within 24 hours. If you have more details to add, please reply to this email.",
    "For your security, please keep passwords, PINs and verification codes private.",
    "Kind regards,\n" +
      (channel === "info" ? "The CoovantaOS Team" : mailboxes[channel].sender),
  ];
  return {
    channel,
    subject: "[" + ticketRef(ticket) + "] " + subjects[channel],
    automatic: true,
    text: paragraphs.join("\n\n"),
    html: brandedMail(
      "We’ve received your message",
      paragraphs
        .map(
          (line) => "<p>" + escapeMail(line).replaceAll("\n", "<br>") + "</p>",
        )
        .join(""),
      "Automatic acknowledgement",
    ),
  };
}

export function inboundLetter(payload: unknown, now = Date.now()) {
  const parsed = event.safeParse(payload);
  if (!parsed.success) return null;
  const { email, thread_id, inbox_id, email_id } = parsed.data.data;
  if (email_id && email_id !== email.id) return null;
  // Do not send delayed receipts for old conversations or replayed historical events.
  for (const value of [parsed.data.created_at, email.received_at]) {
    if (!value) continue;
    const age = now - Date.parse(value);
    if (!Number.isFinite(age) || age < -60000 || age > 48 * 60 * 60 * 1000)
      return null;
  }
  const to = mailbox(email.from);
  if (!to || /@(?:[^@]+\.)?coovantaos\.com\.ng$/i.test(to)) return null;
  const local = to.split("@")[0];
  if (
    /^(?:no[._-]?reply|do[._-]?not[._-]?reply|postmaster|mailer[._-]?daemon|bounce[s]?|auto[._-]?(?:reply|response)|notifications?|listserv|unsubscribe)(?:$|[._+-])/i.test(
      local,
    )
  )
    return null;
  if (
    /^\s*(?:(?:automatic|automated|auto)[ -]?(?:repl(?:y|ies)|response|acknowledg(?:e)?ment)|out of (?:the )?office|undeliverable|delivery (?:status|failure|failed)|mail delivery|returned mail|vacation (?:reply|response)|we received your coovantaos|thank you for (?:contacting coovantaos|your coovantaos enquiry))/i.test(
      email.subject || "",
    )
  )
    return null;
  // Only answer a directly addressed inbox. If copied to two teams, prefer
  // the first matching To address and use the same provider idempotency key.
  const channel = email.to
    .map(mailbox)
    .map((v) => channels.find((c) => mailboxes[c].email === v))
    .find(Boolean);
  if (!channel) return null;
  const id = email.message_id?.trim() || "";
  const match = id.match(/^<?([^<>\s@]{1,240}@[^<>\s@]{1,190})>?$/);
  const threadId =
    match && /^[\x21-\x7e]+$/.test(id) ? "<" + match[1] + ">" : undefined;
  const unique = createHash("sha256")
    .update(to + "\n" + (threadId || email.id))
    .digest("hex");
  const subject =
    email.subject
      ?.replace(/[\x00-\x1f]+/g, " ")
      .trim()
      .slice(0, 180) || "Email request";
  const ref = subject.match(/\[COO-(\d{6,15})\]/i);
  const received = email.received_at || parsed.data.created_at;
  return {
    params: {
      p_key: unique,
      p_box: channel,
      p_from: to,
      p_inbox: inbox_id,
      p_thread: thread_id,
      p_email: email.id,
      p_subject: subject,
      p_reference: ref ? Number(ref[1]) : null,
      p_message: threadId || null,
      p_received: received,
    },
    acknowledge:
      parsed.data.type === "inbox.thread.created" &&
      !ref &&
      !/^\s*(?:re|aw|sv|rép)\s*:/i.test(subject) &&
      now - Date.parse(received) < 7200000,
    envelope: { to, threadId, idempotencyKey: "inbox-receipt-" + unique },
  };
}
export function inboxReceipt(
  payload: unknown,
  ticket: number,
  now = Date.now(),
) {
  const item = inboundLetter(payload, now);
  return item?.acknowledge
    ? { ...item.envelope, ...receipt(item.params.p_box, ticket) }
    : null;
}
