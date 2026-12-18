import {
  address,
  contact,
  phone,
  phoneHref,
  mailboxes,
} from "./platform-contact";

export { contact };
export const BRAND_COLOR = "#0055E7";
export const BRAND_NAME = "CoovantaOS";
export const BRAND_DOMAIN = "coovantaos.com.ng";
const origin = "https://" + BRAND_DOMAIN;
export const logoUrl = origin + "/coovantaos-logo.png";
export const escapeMail = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
export function withContact(text: string) {
  return text.endsWith(address + "\n" + origin)
    ? text
    : [
        text + "\n",
        "CoovantaOS",
        "Support · " + mailboxes.support.email,
        "Enquiries · " + mailboxes.enquiry.email,
        "General · " + contact + " · " + phone,
        address,
        origin,
      ].join("\n");
}
export function mailButton(label: string, href: string) {
  return `<p style="margin:26px 0"><a href="${escapeMail(href)}" style="display:inline-block;padding:13px 22px;border-radius:8px;background:${BRAND_COLOR};color:white;text-decoration:none;font-weight:600">${escapeMail(label)}</a></p>`;
}
// Only pass trusted template HTML as content. Dynamic headings and labels are escaped here.
export function brandedMail(title: string, content: string, subtitle?: string) {
  return `<!doctype html><html lang="en" data-coovanta-mail="1"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeMail(title)}</title></head>
 <body style="margin:0;background:#f1f5fb;color:#122541;font-family:Arial,sans-serif">
 <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 10px">
 <table role="presentation" width="100%" bgcolor="#ffffff" cellpadding="0" cellspacing="0" style="max-width:600px;border-radius:14px;border:1px solid #dfe7f4;border-top:5px solid ${BRAND_COLOR};overflow:hidden">
 <tr><td align="left" style="padding:20px 26px 16px;border-bottom:1px solid #e7edf7">
 <a href="${origin}"><img alt="CoovantaOS" width="165" height="55" src="${logoUrl}" style="display:block;border:0;color:#062363;font-weight:bold;font-size:21px"></a></td></tr>
 <tr><td align="left" style="padding:26px;font-size:16px;line-height:1.65;overflow-wrap:anywhere">
 <h1 style="color:#062363;font-size:24px;line-height:1.3;margin:0 0 16px">${escapeMail(title)}</h1>${subtitle ? `<p style="color:#415674">${escapeMail(subtitle)}</p>` : ""}${content}</td></tr>
 <tr><td align="left" bgcolor="#eff5ff" style="padding:20px 26px;font-size:13px;line-height:1.85;color:#455b7b;border-top:1px solid #dce8fa">
 <a style="color:#062363;text-decoration:none;font-weight:700" href="${origin}">CoovantaOS</a><br>
 Support &nbsp; <a href="mailto:${mailboxes.support.email}" style="color:${BRAND_COLOR}">${mailboxes.support.email}</a><br>
 Enquiries &nbsp; <a href="mailto:${mailboxes.enquiry.email}" style="color:${BRAND_COLOR}">${mailboxes.enquiry.email}</a><br>
 General &nbsp; <a href="mailto:${contact}" style="color:${BRAND_COLOR}">${contact}</a> &nbsp;·&nbsp; <a href="${phoneHref}" style="color:${BRAND_COLOR};white-space:nowrap">${phone}</a><br>
 ${escapeMail(address)}<br><a href="${origin}" style="color:${BRAND_COLOR}">${BRAND_DOMAIN}</a></td></tr>
 </table></td></tr></table></body></html>`;
}
