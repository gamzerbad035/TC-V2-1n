const escape = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
export function registrationEmail(title: string, content: string) {
  return `<!doctype html><html><body style="margin:0;background:#f1f5f9;font-family:Arial,sans-serif;color:#182638"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:40px 16px"><table role="presentation" width="100%" style="max-width:560px;background:#fff;border-radius:16px;overflow:hidden" cellspacing="0" cellpadding="0"><tr><td style="padding:28px 32px;background:#102c35;color:#fff;font-size:24px;font-weight:bold">CoovantaOS</td></tr><tr><td style="padding:32px"><h1 style="margin:0 0 20px;font-size:24px;line-height:1.3">${escape(title)}</h1>${content}<p style="margin-top:28px;font-size:13px;color:#64748b">Need help? <a style="color:#127468" href="mailto:info@coovantaos.com.ng">Contact support</a></p></td></tr><tr><td style="padding:20px 32px;background:#f8fafc;color:#64748b;font-size:12px">CoovantaOS · Cooperative management, simplified.</td></tr></table></td></tr></table></body></html>`;
}
export function registrationCodeEmail(code: string) {
  return {
    subject: "Your CoovantaOS verification code",
    html: registrationEmail(
      "Verify your email",
      `<p style="line-height:1.7">Enter this code on the registration page to confirm your email address.</p><div style="margin:24px 0;padding:20px;background:#eef8f5;text-align:center;font-size:34px;letter-spacing:8px;font-weight:bold;color:#126454">${escape(code)}</div><p style="line-height:1.7;color:#64748b">This code expires in 10 minutes. Do not share it. If you didn’t request it, you can ignore this email.</p>`,
    ),
  };
}
export function registrationOpenedEmail(
  name: string,
  id: string,
  trial: boolean,
  loginUrl?: string,
) {
  if (trial && loginUrl) {
    return {
      subject: "Your CoovantaOS seven-day trial is active",
      html: registrationEmail(
        "Your seven-day trial is active",
        `<p>Welcome to CoovantaOS, <strong>${escape(name)}</strong>.</p><p>No payment is required. You can add up to 10 members.</p><p>Cooperative ID: <strong>${escape(id)}</strong></p><p><a href="${escape(loginUrl)}">Sign in to your cooperative</a> with your Cooperative ID and password.</p>`,
      ),
    };
  }
  return {
    subject: "Welcome to CoovantaOS — account created",
    html: registrationEmail(
      "Welcome to CoovantaOS",
      `<p style="line-height:1.7">Your account for <strong>${escape(name)}</strong> has been created successfully.</p><div style="padding:20px;background:#eef8f5;border-radius:10px"><span style="font-size:12px;color:#526775">COOPERATIVE ID</span><p style="font-size:22px;font-weight:bold;margin:8px 0 0">${escape(id)}</p></div><p style="line-height:1.7">${trial ? "Your application is now awaiting review." : "Complete your subscription payment to submit your application for review."} We aim to activate your account within <strong>24–48 hours</strong> ${trial ? "of submission" : "after payment"}, subject to verification.</p><p style="line-height:1.7">We’ll email you when your account is ready. You’ll sign in using your Cooperative ID and the password you chose.</p>`,
    ),
  };
}
