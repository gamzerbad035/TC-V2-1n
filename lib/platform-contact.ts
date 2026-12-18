// Public CoovantaOS details. Cooperative and member contact records are separate.
export const contact = "info@coovantaos.com.ng";
export const phone = "+234 912 664 2933";
export const phoneHref = "tel:" + phone.replace(/\s/g, "");
export const address =
  "Suite 211, Ammsco Plaza, Opposite Murtala Muhammad Square, Kaduna State.";

export const channels = ["enquiry", "support", "info"] as const;
export type ContactChannel = (typeof channels)[number];
export const mailboxes = {
  support: {
    email: "support@coovantaos.com.ng",
    sender: "CoovantaOS Support",
    title: "Customer support",
    detail: "Sign-in issues, billing and technical help",
  },
  enquiry: {
    email: "enquiry@coovantaos.com.ng",
    sender: "CoovantaOS Enquiries",
    title: "Plans and demos",
    detail: "Pricing, registration and product walkthroughs",
  },
  info: {
    email: contact,
    sender: "CoovantaOS",
    title: "General information",
    detail: "Partnerships, media and official correspondence",
  },
} as const;
export const whatsappHref = "https://wa.me/" + phone.replace(/\D/g, "");
