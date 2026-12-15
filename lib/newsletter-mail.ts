import { brandedMail, escapeMail } from "./email-brand";
import { newsletterImage } from "./newsletter-image";
type Issue = {
  title: string;
  body: string;
  config?: { image?: string; alt?: string; cta?: string; code?: string };
};
export function newsletterMail(c: Issue, url?: string) {
  const image = newsletterImage(c.config?.image);
  const caption = c.config?.alt || "";
  const note = url
    ? "You subscribed to CoovantaOS newsletters and product updates."
    : "Preview for your account only.";
  const paragraphs = [c.body, note + (url ? " Unsubscribe at " + url : "")];
  const content =
    (image
      ? `<img src="${escapeMail(image)}" width="548" alt="${escapeMail(caption)}" style="display:block;width:100%;height:auto;max-width:548px;border-radius:10px;margin:0 0 22px">`
      : "") +
    '<p style="white-space:pre-wrap;line-height:1.75">' +
    escapeMail(c.body).replace(/\r?\n/g, "<br>") +
    "</p>" +
    '<p style="margin-top:30px;padding-top:16px;border-top:1px solid #dfe7f4;color:#455b7b;font-size:13px">' +
    note +
    (url
      ? ' <a style="color:#0055E7" href="' +
        escapeMail(url) +
        '">Unsubscribe</a>'
      : "") +
    "</p>";
  return {
    paragraphs,
    html: brandedMail(c.title, content),
    text: paragraphs.join("\n\n"),
  };
}
