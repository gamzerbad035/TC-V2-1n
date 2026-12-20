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
  | "wallet.receipt_pending"
  | "savings.contribution_declined"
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
  "wallet.receipt_pending": "Bank transfer awaiting allocation",
  "savings.contribution_declined": "Savings contribution declined",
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
// Keep the administrator inbox for cooperative funds and actionable requests.
// A missing or unverified personal address never redirects mail to staff.
function audience(event: ActivitySMS, member?: string | null) {
  switch (event) {
    case "member.created": // Account setup has its own email.
    case "savings.programme_created":
    case "savings.programme_updated":
    case "savings.programme_paused":
      return null;
    case "wallet.deposit":
      // Only an explicitly cooperative checkout supplies null.
      return member === null ? "admin" : "member";
    case "member.registration_review":
    case "savings.release_requested":
    case "savings.goal_release":
    case "loan.applied":
    case "service.applied":
    case "wallet.receipt_pending":
    case "wallet.withdrawal_pending":
    case "wallet.withdrawal_completed":
    case "wallet.withdrawal_failed":
      return "admin";
    default:
      return "member";
  }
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
    const target = audience(input.event, input.member);
    if (!target || (target === "member" && !input.member)) return;
    const db = createAdminClient();
    const { data: org, error } = await db
      .from("organizations")
      .select("name,status")
      .eq("id", input.org)
      .single();
    if (error || !org || !["active", "approved"].includes(org.status)) return;
    let email = "";
    let account = "";
    if (input.member) {
      const m = await db
        .from("members")
        .select("full_name,member_id,email,email_verified,status")
        .eq("id", input.member)
        .eq("organization_id", input.org)
        .maybeSingle();
      if (m.error || !m.data) return;
      if (target === "member") {
        if (
          m.data.email_verified !== true ||
          !["active", "approved"].includes(m.data.status)
        )
          return;
        email = m.data.email?.trim().toLowerCase() || "";
      } else {
        account = [m.data.full_name, m.data.member_id]
          .filter(Boolean)
          .join(" · ");
      }
    }
    if (target === "admin") {
      const owner = await db
        .from("organization_admins")
        .select("email,user_id")
        .eq("organization_id", input.org)
        .eq("status", "active")
        .eq("is_primary", true)
        .maybeSingle();
      if (owner.error || !owner.data?.user_id || !owner.data.email) return;
      email = owner.data.email.trim().toLowerCase();
    }
    if (!/^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$/.test(email)) return;
    const title =
      (
        {
          "member.approved": "Your membership was approved",
          "member.registered": "Member registration received",
          "wallet.transfer": "Transfer received in your wallet",
          "wallet.withdrawal_failed": "Wallet withdrawal failed",
          "savings.withdraw": "Savings withdrawal completed",
          "loan.rejected": "Loan application declined",
        } as Partial<Record<ActivitySMS, string>>
      )[input.event] || labels[input.event].split(".")[0];
    const mode = input.mode === "test" ? "Test · " : "";
    await sendTrackedNotification({
      key: [
        target,
        input.org,
        input.mode || "live",
        input.event,
        input.reference,
        input.member || "cooperative",
      ].join(":"),
      event: "activity." + input.event,
      email,
      org: input.org,
      member: target === "member" ? input.member : null,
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
        target === "member"
          ? "Sign in to your member account to review this activity. If you do not recognise it, contact your cooperative."
          : input.event === "wallet.receipt_pending"
            ? "Open Bank transfer receipts in your cooperative wallet to review and assign this transfer."
            : "Open your cooperative dashboard for details.",
      ].filter(Boolean),
    });
  } catch {
    console.error("Activity email unavailable", { event: input.event });
  }
}
export const sendActivitySMS = sendActivityNotification;

// Both review procedures return a decision without the beneficiary. Read it
// from the committed request, never from the administrator's request body.
export async function notifySavingsDecision(
  org: string,
  id: string,
  table: "savings_contribution_requests" | "withdrawal_requests",
  action: "approve" | "reject" | "disburse",
) {
  try {
    const query = createAdminClient().from(table);
    const { data, error } = await (
      table === "savings_contribution_requests"
        ? query.select("member_id,amount,financial_mode,request_type")
        : query.select("member_id,amount,financial_mode")
    )
      .eq("organization_id", org)
      .eq("id", id)
      .maybeSingle();
    if (error || !data?.member_id) return;
    const contribution =
      table === "savings_contribution_requests" &&
      "request_type" in data &&
      data.request_type !== "withdrawal";
    const event = contribution
      ? action === "approve"
        ? "savings.contributed"
        : "savings.contribution_declined"
      : action === "approve"
        ? "savings.release_approved"
        : action === "reject"
          ? "savings.release_rejected"
          : "savings.release_disbursed";
    await sendActivityNotification({
      org,
      member: data.member_id,
      reference: id,
      mode: data.financial_mode,
      amount: Number(data.amount),
      event,
    });
  } catch {
    console.error("Savings decision notification unavailable");
  }
}
