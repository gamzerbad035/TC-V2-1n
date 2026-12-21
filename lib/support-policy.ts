export type SupportPortal = "platform" | "cooperative" | "member" | "staff";
export type SupportIdentity = {
  id: string;
  name: string;
  org: string | null;
  portal: SupportPortal;
};
export function supportScope(actor: SupportIdentity, inbox: boolean) {
  if (actor.portal === "platform")
    return { channel: "platform", org: null, agent: true };
  if (actor.portal === "staff")
    return { channel: "members", org: actor.org, agent: true };
  if (actor.portal === "cooperative")
    return {
      channel: inbox ? "members" : "platform",
      org: actor.org,
      agent: inbox,
    };
  return { channel: "members", org: actor.org, agent: false };
}
export function canReadSupport(
  actor: SupportIdentity,
  inbox: boolean,
  c: { channel: string; organization_id: string; requester_id: string },
) {
  const s = supportScope(actor, inbox);
  return (
    c.channel === s.channel &&
    (!s.org || c.organization_id === s.org) &&
    (s.agent || c.requester_id === actor.id)
  );
}
export const SUPPORT_QUESTIONS = [
  {
    question: "How do I add a member?",
    answer:
      "Open Members in your cooperative dashboard and select Add member. Complete the required details and follow the account invitation steps.",
  },
  {
    question: "How do I fund my cooperative wallet?",
    answer:
      "Open Wallet and select Deposit. Complete the Paystack checkout. Your wallet is credited after the payment is verified. If you were charged but cannot see the credit, speak to an agent before paying again.",
  },
  {
    question: "How do I change my subscription?",
    answer:
      "Open your subscription page to review available plans and the change summary. Complete an upgrade through Paystack. Check the effective date and feature changes before confirming a downgrade.",
  },
  {
    question: "How do I enable two-factor authentication?",
    answer:
      "Open Settings and follow the two-factor authentication setup. Add the account to your authenticator app and enter the current code to confirm.",
  },
  {
    question: "How does registration approval work?",
    answer:
      "Verify your email and complete the registration payment. CoovantaOS reviews your cooperative before activating dashboard access. A support agent can help with an account-specific update.",
  },
  {
    question: "How do staff help members?",
    answer:
      "Cooperative owners and staff with Member support access can handle live conversations. Owners can assign conversations to eligible staff by name.",
  },
  {
    question: "Why is a feature locked?",
    answer:
      "Some features depend on your subscription. Open the feature to review the upgrade information, or compare plans on your subscription page.",
  },
] as const;
export function needsHuman(text: string) {
  return /\b(agent|human|person|representative|missing|charged|fraud|refund|dispute|password|otp|secret|hacked)\b/i.test(
    text,
  );
}

// Compare identities, not just counts. One agent may claim a conversation
// at the same time that a different cooperative asks for help.
export function newWaitingRequest(
  previous: Set<string> | null,
  current: string[],
) {
  return previous ? current.find((id) => !previous.has(id)) : undefined;
}
