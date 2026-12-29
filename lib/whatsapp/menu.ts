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
  | "savings"
  | "loans"
  | "membership"
  | "thanks"
  | "office";

export const welcomeFlyer = site + "/images/whatsapp-welcome.jpg";
const greeting =
  /^(?:hello+|hi+|hey|good (?:morning|afternoon|evening|day)|sala+m|as+ala+mu ?alaikum|as+ala+mu ?alaykum|👋[🏻-🏿]?)(?:[ ,]+(?:there|team|coovantaos))?[ ,.?!]*(?:👋[🏻-🏿]?)?$/iu;

function salutation(name?: string) {
  const display = name?.trim() ?? "";
  if (
    !/^[\p{L}][\p{L}\p{M}’' -]{0,60}$/u.test(display) ||
    /^(?:whatsapp customer|customer|admin|unknown|null|undefined|user)$/i.test(
      display,
    )
  )
    return "Hello!";
  const first = display
    .replace(/^(?:mr|mrs|ms|dr|engr|alhaji|hajia) +/i, "")
    .split(" ")[0];
  return first.length > 25 ? "Hello!" : "Hello, " + first + "!";
}
function handoff(input: string) {
  const next =
    /\b(otp|pin|password|locked|login|sign in|hacked|fraud|unauthorised|unauthorized)\b/i.test(
      input,
    )
      ? "For your security, please don’t send any credentials. If you suspect unauthorised access, contact your cooperative immediately."
      : /\b(payment|deposit|withdrawal|debited|credited|transfer|refund|transaction)\b/i.test(
            input,
          )
        ? "If a payment is missing, please share only the transaction reference and date. Avoid repeating the payment while it’s being checked."
        : /\b(loans?|savings?|contributions?)\b/i.test(input)
          ? "Your cooperative manages approvals and account balances. Please tell us which step you need help with, without sharing financial documents."
          : "If you haven’t already, please describe what you need help with in a few words.";
  return [
    "Thank you for contacting CoovantaOS. Your message is in our support queue.",
    next,
    "While you’re waiting, reply MENU to return to automated help.",
    caution,
    "Our team is available " +
      hours +
      " You can also email " +
      mailboxes.support.email +
      ".",
  ].join("\n\n");
}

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
  if (greeting.test(key) || /^(menu|help|0)$/.test(key)) return "menu";
  const enquiry = key
    .replace(
      /^(?:hi|hello|hey|good (?:morning|afternoon|evening|day))[\s,!.?]+/,
      "",
    )
    .replace(/^please[ ,]+/, "");
  if (
    /^(?:thanks|thank you|many thanks)(?: so much| very much)?$/.test(enquiry)
  )
    return "thanks";
  if (
    /^(?:how (?:do|can) i (?:join|become a member of) (?:a|my|an existing) cooperative|member registration|membership)$/.test(
      enquiry,
    )
  )
    return "membership";
  if (
    /^(?:savings?|how (?:do|does) savings work|how (?:do|can) i (?:save|make a savings contribution)|tell me about savings)$/.test(
      enquiry,
    )
  )
    return "savings";
  if (
    /^(?:loans?|how (?:do|does) loans? work|how (?:do|can) i apply for a loan|tell me about loans)$/.test(
      enquiry,
    )
  )
    return "loans";
  if (/^(address|office|hours|location)$/.test(enquiry)) return "office";
  if (/^(prices?|plans?|packages?|cost|how much)$/.test(enquiry))
    return "pricing";
  if (/^(register|registration|free trial|sign up)$/.test(enquiry))
    return "trial";
  if (/^(sign in|log in|password reset|forgot password)$/.test(enquiry))
    return "login";
  return (
    choices.find(
      (c, i) =>
        key === c.id || key === String(i + 1) || key === c.title.toLowerCase(),
    )?.id ?? classify(enquiry)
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
function menuReply(text = welcome) {
  return {
    payload: {
      ...menu,
      interactive: { ...menu.interactive, body: { text } },
    },
    body: text + "\n" + choices.map((c) => c.title).join(" • "),
  };
}

export function replyText(topic: Intent, prices?: PlanPrices, input = "") {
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
    case "thanks":
      return "You’re welcome. We’re glad to help.";
    case "membership":
      return (
        "To join an existing cooperative, ask its administrator for an invitation or find its page at " +
        site +
        "/find-cooperative. Your cooperative reviews membership applications."
      );
    case "savings":
      return "Sign in to your member account and open Savings. You can set a personal goal or join an available cooperative programme. Review the terms and your wallet balance before contributing.";
    case "loans":
      return "Your cooperative sets the terms and decides which loans to approve. Sign in to your member account, open Loans and review the available options and repayment schedule before applying.";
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
      return handoff(input);
    case "stop":
      return "";
    default:
      return welcome;
  }
}
export function responseFor(
  topic: Intent,
  prices?: PlanPrices,
  input = "",
  profileName?: string,
) {
  if (topic === "menu" && greeting.test(input.trim().replace(/\s+/g, " "))) {
    // A WhatsApp list cannot use a media header. Keep the greeting on
    // the flyer and send the native list as the next message.
    const caption = salutation(profileName) + " Welcome to CoovantaOS.";
    return {
      body: caption,
      payload: { type: "image", image: { link: welcomeFlyer, caption } },
      followUp: menuReply(
        "I’m the automated assistant. How can I help you today?\n\nChoose an option below, ask a question or reply AGENT to speak to our team.",
      ),
    };
  }
  if (topic === "stop") return null;
  if (topic === "menu" || topic === "start") return menuReply();
  const body =
    replyText(topic, prices, input) +
    (topic === "human"
      ? ""
      : "\n\nReply MENU for more options or AGENT for support.");
  return {
    body,
    payload: { type: "text", text: { body, preview_url: false } },
  };
}
