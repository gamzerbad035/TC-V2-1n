export function businessCodeEmail(code: string, signup: boolean) {
  const title = signup
    ? "Verify your business email"
    : "Sign in to Business POS";
  const instruction = signup
    ? "Enter this code on the CoovantaOS setup page to continue registering your business."
    : "Enter this code on your business sign-in page to open your POS workspace.";
  return {
    subject: title + " · CoovantaOS",
    text:
      title +
      "\n\n" +
      instruction +
      "\n\n" +
      code +
      "\n\nUse your latest code. If you didn’t request it, you can ignore this email.",
    html: `<div style="background:#f1f5f4;padding:32px 14px;font:16px/1.6 Arial,sans-serif;color:#142f2e"><div style="max-width:500px;margin:auto;background:white;border-radius:16px;overflow:hidden"><div style="background:#123b39;color:white;padding:18px 28px;font-weight:700">CoovantaOS &nbsp;·&nbsp; Business POS</div><div style="padding:24px 28px"><h1 style="font-size:24px;margin:0">${title}</h1><p>${instruction}</p><p style="background:#eef5f3;padding:16px;text-align:center;font:700 32px monospace;letter-spacing:4px">${code}</p><p style="font-size:14px;color:#546965">Use your latest code and keep it private. If you didn’t request it, you can ignore this email.</p></div></div></div>`,
  };
}
