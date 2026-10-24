import { createAdminClient } from "@/lib/supabase/server";
import { sendSMS } from "@/lib/sms";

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
  return `${name}: ${labels[event]}${money}. Ref: ${ref}. Open your TrustCoop account for details.`;
}
// Call only after the matching action commits. A delivery problem must never undo it.
// A persistent claim prevents parallel/replayed requests from sending the same alert.
export async function sendActivitySMS(input: {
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
      .select("name")
      .eq("id", input.org)
      .single();
    if (error || !org) return;
    const message = activitySMSText(
      input.event,
      org.name,
      input.reference,
      input.amount,
    );
    const key = `${input.org}:${input.mode || "live"}:${input.event}:${input.reference}:${input.member || "cooperative"}`;
    const claim = await db.rpc("claim_activity_sms", {
      p_org: input.org,
      p_member: input.member || null,
      p_key: key,
      p_event: input.event,
      p_message: message,
    });
    if (claim.error || !claim.data?.phone) return;
    const result = await sendSMS({ to: claim.data.phone, message });
    await db
      .from("activity_sms_deliveries")
      .update({
        status: result.success ? "sent" : "failed",
        finished_at: new Date().toISOString(),
      })
      .eq("organization_id", input.org)
      .eq("event_key", key);
  } catch {
    console.error("Activity SMS unavailable", { event: input.event });
  }
}
