import { mailboxes, type ContactChannel } from "@/lib/platform-contact";
import { sendEmail } from "@/lib/email";
import { brandedMail, escapeMail } from "@/lib/email-brand";

export function notifyTeam(
  email: string,
  details: string,
  key: string,
  subject = "Homepage enquiry",
  channel: ContactChannel = "enquiry",
) {
  const text = "From: " + email + "\n\n" + details;
  return sendEmail({
    to: mailboxes[channel].email,
    replyTo: email,
    subject: "[Website] " + subject,
    html: brandedMail(
      "New website enquiry",
      '<p style="white-space:pre-wrap">' +
        escapeMail(text).replace(/\r?\n/g, "<br>") +
        "</p>",
    ),
    text,
    idempotencyKey: "enquiry-" + key,
  });
}
