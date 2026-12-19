export const rights = {
  whatsapp: "View WhatsApp inbox",
  wa_reply: "Take and reply to WhatsApp chats",
  live: "Join and reply to live chats",
  support: "Read support email",
  enquiry: "Read enquiry email",
  email_reply: "Reply from permitted inboxes",
  tickets: "Manage tickets and internal notes",
  resolve: "Resolve chats and close assigned tickets",
  lookup: "Look up cooperatives and subscriptions",
  diagnostics: "View WhatsApp delivery errors",
} as const;
export type Right = keyof typeof rights;
export const keys = Object.keys(rights) as Right[];
export const presets: { title: string; permissions: Right[] }[] = [
  {
    title: "Customer Support Officer",
    permissions: [
      "whatsapp",
      "wa_reply",
      "live",
      "support",
      "enquiry",
      "email_reply",
      "tickets",
      "resolve",
    ],
  },
  {
    title: "Technical Support Officer",
    permissions: [
      "whatsapp",
      "wa_reply",
      "live",
      "support",
      "email_reply",
      "tickets",
      "resolve",
      "lookup",
      "diagnostics",
    ],
  },
];
export type Officer = {
  id: string;
  seat: number;
  name: string;
  title: string;
  state: string;
  permissions: Right[];
  email: string;
  revision: string;
  last_seen: string | null;
  invite_until: string | null;
};
export function validRights(p: Right[]) {
  return (
    p.length > 0 &&
    new Set(p).size === p.length &&
    p.every((k) => keys.includes(k)) &&
    (!p.includes("wa_reply") || p.includes("whatsapp")) &&
    (!p.includes("email_reply") ||
      p.includes("support") ||
      p.includes("enquiry")) &&
    (!p.includes("resolve") ||
      p.includes("wa_reply") ||
      p.includes("tickets") ||
      p.includes("live"))
  );
}
export const sources = ["WhatsApp", "Live chat", "Email", "Other"] as const;
export const priorities = ["Normal", "High", "Urgent"] as const;
export const statuses = [
  "New",
  "Assigned",
  "In progress",
  "Awaiting customer",
  "Escalated",
  "Resolved",
  "Closed",
] as const;

export const ticketRef = (id: number) => "COO-" + String(id).padStart(6, "0");
export function ticketAccess(
  box: string | null,
  rights: Right[],
  owner = false,
) {
  return (
    owner ||
    (rights.includes("tickets") &&
      (!box ||
        ((box === "support" || box === "enquiry") && rights.includes(box))))
  );
}
