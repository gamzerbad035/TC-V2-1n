import {brandedMail} from "./email-brand"
const escape = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
export function registrationEmail(title: string, content: string) {
  return brandedMail(title,content)
}
export function registrationCodeEmail(code: string) {
  return {
    subject: "Your CoovantaOS verification code",
    html: registrationEmail(
      "Verify your email",
      `<p style="line-height:1.7">Enter this code on the registration page to confirm your email address.</p><div style="margin:24px 0;padding:20px;background:#eff6ff;text-align:center;font-size:34px;letter-spacing:8px;font-weight:bold;color:#0055e7">${escape(code)}</div><p style="line-height:1.7;color:#64748b">This code expires in 10 minutes. Do not share it. If you didn’t request it, you can ignore this email.</p>`,
    ),
  };
}
export function registrationOpenedEmail(
  name: string,
  id: string,
  trial: boolean,
  loginUrl?: string,
  test = false,
) {
  const active = trial && loginUrl;
  const subject = active
    ? "Your CoovantaOS seven-day trial is active"
    : test
      ? "CoovantaOS test registration confirmed"
      : "CoovantaOS application received";
  const heading = active
    ? "Your seven-day trial is active"
    : test
      ? "Test application received"
      : "Application received";
  const intro = active
    ? "Welcome to CoovantaOS. Your trial is ready for"
    : trial
      ? "We received the application for"
      : test
        ? "We verified the test payment and received the test application for"
        : "We have confirmed your subscription payment and received the application for";
  const details = active
    ? "You can add up to 10 members during your trial. No payment is required."
    : test
      ? "This is a test transaction. No funds were collected. We will email you when the review is complete."
      : "Our team will review your registration details and email you with a decision. This usually takes 24–48 hours.";
  const next = active
    ? "Sign in with your Cooperative ID and password."
    : trial
      ? "Please keep your Cooperative ID for your records."
      : "Your subscription begins upon approval. Please keep your Cooperative ID for your records.";
  return {
    subject,
    paragraphs: [
      `${intro} ${name}.`,
      `Cooperative ID: ${id}`,
      details,
      active ? next + " " + loginUrl : next,
    ],
    html: registrationEmail(
      heading,
      `
      <p style="line-height:1.65">${intro} <strong>${escape(name)}</strong>.</p>
      <div style="padding:18px 20px;background:#eff6ff;border-radius:10px">
        <span style="font-size:12px;color:#465874;letter-spacing:1px">COOPERATIVE ID</span>
        <p style="font-size:21px;font-weight:bold;color:#062363;margin:6px 0 0">${escape(id)}</p>
      </div>
      <p style="line-height:1.65">${details}</p>
      <p style="line-height:1.65">${next}</p>
      ${active ? `<a style="color:#0055e7;font-weight:bold" href="${escape(loginUrl)}">Sign in to your cooperative</a>` : ""}
    `,
    ),
  };
}
