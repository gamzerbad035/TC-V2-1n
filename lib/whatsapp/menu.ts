import { classify } from "./classifier";
import { address, contact, mailboxes, phone } from "../platform-contact";
import { type PlanPrices, tiers } from "../plan-prices";

const site = "https://coovantaos.com.ng";
export const choices = [
  {
    id: "trial",
    title: "Start a free trial",
    description: "Register your cooperative for 7 days free",
  },
  {
    id: "pricing",
    title: "Plans and pricing",
    description: "Compare monthly and annual subscriptions",
  },
  {
    id: "demo",
    title: "Request a demo",
    description: "Arrange a walkthrough for your team",
  },
  {
    id: "login",
    title: "Sign-in help",
    description: "Find your cooperative or reset your password",
  },
  {
    id: "human",
    title: "Talk to support",
    description: "Ask a member of our team for help",
  },
] as const;
export type Intent =
  | (typeof choices)[number]["id"]
  | "menu"
  | "start"
  | "stop"
  | "contact"
  | "overview"
  | "office";
export function intent(input: string): Intent {
  const key = input
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[.!?]+$/, "")
    .trim();
  if (
    /^(?:please )?(?:stop(?: messaging me| messages)?|unsubscribe|opt out|cancel messages)(?: please)?$/.test(
      key,
    )
  )
    return "stop";
  if (key === "start") return "start";
  if (
    /^(hello|hi|hey|menu|help|good (morning|afternoon|evening)|salam|assalamu alaikum|0)$/.test(
      key,
    )
  )
    return "menu";
  if (/^(address|office|hours|location)$/.test(key)) return "office";
  if (/^(prices?|plans?|packages?|cost|how much)$/.test(key)) return "pricing";
  if (/^(register|registration|free trial|sign up)$/.test(key)) return "trial";
  if (/^(sign in|log in|password reset|forgot password)$/.test(key))
    return "login";
  return (
    choices.find(
      (c, i) =>
        key === c.id || key === String(i + 1) || key === c.title.toLowerCase(),
    )?.id ?? classify(key)
  );
}
export const welcome =
  "Welcome to CoovantaOS. I’m the automated assistant. Ask a question, choose an option or reply AGENT to speak to our team.";
export const hours =
  "Monday to Friday, 9 am–5 pm and Saturday, 10 am–2 pm (WAT).";
export const caution = "Never share passwords, PINs or verification codes.";
export const menu = {
  type: "interactive",
  interactive: {
    type: "list",
    header: { type: "text", text: "CoovantaOS" },
    body: { text: welcome },
    footer: { text: caution },
    action: {
      button: "Choose an option",
      sections: [{ title: "How can we help?", rows: choices }],
    },
  },
};
export function replyText(topic: Intent, prices?: PlanPrices) {
  switch (topic) {
    case "pricing": {
      const naira = (n: number) => "₦" + n.toLocaleString("en-NG");
      const rates = prices
        ? tiers
            .map(
              (t) =>
                t[0].toUpperCase() +
                t.slice(1) +
                "  ·  " +
                naira(prices[(t + "_monthly") as keyof PlanPrices]) +
                "/month or " +
                naira(prices[(t + "_annual") as keyof PlanPrices]) +
                "/year",
            )
            .join("\n")
        : "";
      return [
        rates && "Current base prices",
        rates,
        "See plan features and available offers at " + site + "/#pricing",
      ]
        .filter(Boolean)
        .join("\n\n");
    }
    case "trial":
      return (
        "Your 7-day free trial starts when you verify your email. You can add up to 10 members and one administrator. No payment is required.\n\n" +
        site +
        "/auth/register-org?plan=trial"
      );
    case "demo":
      return (
        "Request a walkthrough at " +
        site +
        "/contact#contact-form. Include your cooperative’s name, approximate member count and preferred time so our team can arrange a demo."
      );
    case "login":
      return (
        "Find your cooperative at " +
        site +
        "/find-cooperative and open its sign-in page. If you’ve forgotten your password, use the reset option there.\n\n" +
        caution
      );
    case "overview":
      return (
        "CoovantaOS helps cooperatives manage members, savings, loans and reports in one place. Explore the platform at " +
        site +
        "."
      );
    case "contact":
      return [
        ...Object.values(mailboxes).map((m) => m.title + " · " + m.email),
        "Phone and WhatsApp · " + phone,
      ].join("\n");
    case "office":
      return address + "\n" + hours + "\n" + contact;
    case "human":
      return (
        "Your message is in our support queue. Please describe what you need help with. " +
        caution +
        "\n\nOur team is available " +
        hours +
        " You can also email " +
        mailboxes.support.email +
        "."
      );
    case "stop":
      return "";
    default:
      return welcome;
  }
}
export function responseFor(topic: Intent, prices?: PlanPrices) {
  if (topic === "stop") return null;
  if (topic === "menu" || topic === "start")
    return {
      payload: menu,
      body: welcome + "\n" + choices.map((c) => c.title).join(" • "),
    };
  const body =
    replyText(topic, prices) +
    (topic === "human"
      ? ""
      : "\n\nReply MENU for more options or AGENT for support.");
  return {
    body,
    payload: { type: "text", text: { body, preview_url: false } },
  };
}
