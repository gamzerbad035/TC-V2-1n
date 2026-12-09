import { createAdminClient } from "@/lib/supabase/server";
import { sendTrackedNotification } from "@/lib/notification-email";

export type ActivitySMS =
  | "member.registration_review"
  | "savings.contributed"
  | "member.created"
  | "member.approved"
  | "member.registered"
  | "wallet.deposit"
  | "wallet.transfer"
  | "wallet.withdrawal_pending"
  | "wallet.withdrawal_completed"
  | "wallet.withdrawal_failed"
  | "savings.deposit"
  | "savings.withdraw"
  | "loan.applied"
  | "loan.approved"
  | "loan.rejected"
  | "loan.repaid"
  | "loan.disbursed"
  | "savings.enrolled";
const labels: Record<ActivitySMS, string> = {
  "member.registration_review":
    "New member registration received. Open Members to review the application",
  "savings.contributed": "Savings programme contribution completed",
  "member.created":
    "Membership approved. Check your email to set your password and finish account setup.",
  "member.approved":
    "Membership approved. Sign in after confirming your email.",
  "member.registered":
    "Registration received. Check your email to verify your account. Your cooperative will review your membership.",
  "wallet.deposit": "Wallet deposit confirmed",
  "wallet.transfer": "Cooperative transfer received in your wallet",
  "wallet.withdrawal_pending":
    "Wallet withdrawal requested. Awaiting payment confirmation",
  "wallet.withdrawal_completed": "Wallet withdrawal completed",
  "wallet.withdrawal_failed":
    "Wallet withdrawal failed. Check your wallet for the released funds",
  "savings.deposit": "Savings deposit completed",
  "savings.withdraw": "Savings withdrawal completed to your wallet",
  "loan.applied": "Loan application received. Awaiting cooperative review",
  "loan.approved": "Loan approved. Disbursement is a separate step",
  "loan.rejected": "Loan application declined. Sign in to view the decision",
  "loan.repaid": "Loan repayment completed",
  "loan.disbursed": "Loan disbursement completed",
  "savings.enrolled": "Savings programme enrolment confirmed",
};
export function activitySMSText(
  event: ActivitySMS,
  cooperative: string,
  reference: string,
  amount?: number,
) {
  const name = cooperative.replace(/[\r\n\t]+/g, " ").slice(0, 70);
  const ref = reference.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80);
  const money =
    amount !== undefined && Number.isFinite(amount) && amount > 0
      ? `: NGN ${amount.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      : "";
  return `${name}: ${labels[event]}${money}. Ref: ${ref}. Open your CoovantaOS account for details.`;
}
// Compatibility name retained for existing action handlers. Automatic activity alerts
// now use email only; explicit cooperative SMS broadcasts keep their separate flow.
export async function sendActivityNotification(input: {
  org: string;
  member?: string | null;
  event: ActivitySMS;
  reference: string;
  amount?: number;
  mode?: string;
}) {
  try {
    const db = createAdminClient();
    const { data: org, error } = await db
      .from("organizations")
      .select("name,status,email,notification_email,email_alerts_enabled")
      .eq("id", input.org)
      .single();
    if (
      error ||
      !org ||
      org.email_alerts_enabled === false ||
      !["active", "approved"].includes(org.status)
    )
      return;
    let email = org.notification_email || org.email;
    if (input.member) {
      const member = await db
        .from("members")
        .select("email,status")
        .eq("id", input.member)
        .eq("organization_id", input.org)
        .maybeSingle();
      if (
        member.error ||
        !member.data ||
        !["active", "approved", "pending"].includes(member.data.status)
      )
        return;
      email = member.data.email;
    }
    if (typeof email !== "string" || !email.includes("@")) return;
    const key = `${input.org}:${input.mode || "live"}:${input.event}:${input.reference}:${input.member || "cooperative"}`;
    await sendTrackedNotification({
      key,
      event: input.event,
      email,
      org: input.org,
      member: input.member,
      title: `CoovantaOS · ${labels[input.event].split(".")[0]}`,
      paragraphs: [
        org.name,
        activitySMSText(input.event, org.name, input.reference, input.amount),
      ],
    });
  } catch {
    console.error("Activity email unavailable", { event: input.event });
  }
}
export const sendActivitySMS = sendActivityNotification;
