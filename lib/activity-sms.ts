import { createAdminClient } from "@/lib/supabase/server";
import { sendTrackedNotification } from "@/lib/notification-email";

export type ActivitySMS =
  | "savings.release_requested"
  | "savings.release_approved"
  | "savings.release_rejected"
  | "savings.release_disbursed"
  | "savings.goal_release"
  | "savings.schedule_failed"
  | "service.applied"
  | "service.approved"
  | "service.rejected"
  | "loan.repayment_failed"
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
  | "savings.goal_created"
  | "savings.schedule_saved"
  | "savings.schedule_paused"
  | "savings.programme_created"
  | "savings.programme_updated"
  | "savings.programme_paused"
  | "savings.enrolled";
const labels: Record<ActivitySMS, string> = {
  "savings.release_requested": "Programme withdrawal requested",
  "savings.goal_release": "Personal savings withdrawal requested",
  "savings.release_approved": "Savings withdrawal approved",
  "savings.release_rejected": "Savings withdrawal declined",
  "savings.release_disbursed": "Savings withdrawal paid",
  "savings.schedule_failed": "Scheduled savings contribution skipped",
  "service.applied": "New service application",
  "service.approved": "Service application approved",
  "service.rejected": "Service application declined",
  "loan.repayment_failed": "Scheduled repayment could not be collected",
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
  "savings.goal_created": "Personal savings goal created",
  "savings.schedule_saved": "Automatic savings authorised",
  "savings.schedule_paused": "Automatic savings paused",
  "savings.programme_created": "Savings programme created",
  "savings.programme_updated": "Savings programme updated",
  "savings.programme_paused": "Savings programme paused",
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
  programme?: string;
}) {
  try {
    const db = createAdminClient();
    const { data: org, error } = await db
      .from("organizations")
      .select("name,status")
      .eq("id", input.org)
      .single();
    if (error || !org || !["active", "approved"].includes(org.status)) return;
    const owner = await db
      .from("organization_admins")
      .select("email,user_id")
      .eq("organization_id", input.org)
      .eq("status", "active")
      .eq("is_primary", true)
      .maybeSingle();
    if (owner.error || !owner.data?.user_id || !owner.data.email) return;
    const email = owner.data.email.trim().toLowerCase();
    let account = "";
    if (input.member) {
      const m = await db
        .from("members")
        .select("full_name,member_id")
        .eq("id", input.member)
        .eq("organization_id", input.org)
        .maybeSingle();
      if (m.error || !m.data) return;
      account = [m.data.full_name, m.data.member_id]
        .filter(Boolean)
        .join(" · ");
    }
    const title =
      (
        {
          "member.created": "Member account created",
          "member.approved": "Member approved",
          "member.registered": "Member registration received",
          "wallet.transfer": "Wallet transfer completed",
          "wallet.withdrawal_failed": "Wallet withdrawal failed",
          "savings.withdraw": "Savings withdrawal completed",
          "loan.rejected": "Loan application declined",
        } as Partial<Record<ActivitySMS, string>>
      )[input.event] || labels[input.event].split(".")[0];
    const mode = input.mode === "test" ? "Test · " : "";
    await sendTrackedNotification({
      key: [
        "admin",
        input.org,
        input.mode || "live",
        input.event,
        input.reference,
        input.member || "cooperative",
      ].join(":"),
      event: "activity." + input.event,
      email,
      org: input.org,
      title: mode + title,
      paragraphs: [
        org.name,
        input.programme || "",
        account,
        input.amount && Number.isFinite(input.amount)
          ? "Amount · ₦" +
            input.amount.toLocaleString("en-NG", {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })
          : "",
        "Reference · " + input.reference,
        "Open your cooperative dashboard for details.",
      ].filter(Boolean),
    });
  } catch {
    console.error("Activity email unavailable", { event: input.event });
  }
}
export const sendActivitySMS = sendActivityNotification;
