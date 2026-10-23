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
export const SUPPORT_KNOWLEDGE = `TrustCoop is a cooperative management platform. Cooperative administrators sign in with their Cooperative ID and password. They can enable authenticator two-factor authentication in Settings. Member accounts belong to a cooperative. Cooperative owners manage members, staff, programmes, applications and contributions. Operations administrators handle member support; other staff roles do not. Wallet deposits use the cooperative's configured Paystack gateway and the current key mode. A payment must be verified before a wallet credit; do not repeat a charged payment. Subscription upgrades use Paystack; registration activation also requires platform background approval. Feature availability depends on the current subscription. Never promise a loan approval, rate, refund, payment outcome, account balance or activation time. Account-specific questions, missing funds, disputed payments, security incidents, password recovery and policy exceptions require a human. You cannot inspect accounts, change data or perform payments. Never ask for passwords, OTPs, card details or API keys.`;
export function needsHuman(text: string) {
  return /\b(agent|human|person|representative|missing|charged|fraud|refund|dispute|password|otp|secret|hacked)\b/i.test(
    text,
  );
}
