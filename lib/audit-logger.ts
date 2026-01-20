import { createAdminClient } from "@/lib/supabase/server"
import type { SupabaseClient } from "@supabase/supabase-js"

type UserType = "member" | "staff" | "cooperative_admin" | "system"
type EntityType = "loan" | "transaction" | "member" | "savings_plan" | "withdrawal_request" | "service_application"

export interface LogEntry {
  organizationId: string
  userType: UserType
  userId: string
  userEmail?: string
  action: string
  entityType?: EntityType
  entityId?: string
  details?: string
  ipAddress?: string
  userAgent?: string
}

/**
 * Log system activities for audit purposes
 */
export async function logSystemActivity(entry: LogEntry, supabase?: SupabaseClient) {
  try {
    const client = supabase || createAdminClient()

    await client.from("system_logs").insert({
      organization_id: entry.organizationId,
      user_type: entry.userType,
      user_id: entry.userId,
      user_email: entry.userEmail,
      action: entry.action,
      entity_type: entry.entityType,
      entity_id: entry.entityId,
      details: entry.details,
      ip_address: entry.ipAddress,
      user_agent: entry.userAgent,
    })

    console.log("[v0] System activity logged:", entry.action)
  } catch (error) {
    console.error("[v0] Failed to log system activity:", error)
    // Don't throw - logging failures shouldn't break the main operation
  }
}

/**
 * Log user login attempts
 */
export async function logLoginAttempt(
  organizationId: string,
  userType: UserType,
  userEmail: string,
  loginStatus: "success" | "failed",
  ipAddress?: string,
  userAgent?: string,
) {
  try {
    const supabase = createAdminClient()

    await supabase.from("login_history").insert({
      organization_id: organizationId,
      user_type: userType,
      user_email: userEmail,
      login_status: loginStatus,
      ip_address: ipAddress,
      user_agent: userAgent,
    })

    console.log("[v0] Login attempt logged:", userEmail, loginStatus)
  } catch (error) {
    console.error("[v0] Failed to log login attempt:", error)
  }
}

/**
 * Log loan approval
 */
export async function logLoanApproval(
  organizationId: string,
  userId: string,
  userType: UserType,
  loanId: string,
  loanAmount: number,
  memberName: string,
) {
  await logSystemActivity({
    organizationId,
    userType,
    userId,
    action: "loan_approved",
    entityType: "loan",
    entityId: loanId,
    details: `Approved loan of ₦${loanAmount.toLocaleString()} for ${memberName}`,
  })
}

/**
 * Log loan disbursement
 */
export async function logLoanDisbursement(
  organizationId: string,
  userId: string,
  userType: UserType,
  loanId: string,
  loanAmount: number,
  memberName: string,
  accountNumber?: string,
) {
  await logSystemActivity({
    organizationId,
    userType,
    userId,
    action: "loan_disbursed",
    entityType: "loan",
    entityId: loanId,
    details: `Disbursed ₦${loanAmount.toLocaleString()} to ${memberName}${accountNumber ? ` (Account: ${accountNumber})` : ""}`,
  })
}

/**
 * Log repayment processing
 */
export async function logRepaymentProcessed(
  organizationId: string,
  loanId: string,
  memberName: string,
  amount: number,
  remainingBalance: number,
  processedBy?: string,
) {
  await logSystemActivity({
    organizationId,
    userType: processedBy ? "staff" : "system",
    userId: processedBy || "system",
    action: "repayment_processed",
    entityType: "loan",
    entityId: loanId,
    details: `Processed ₦${amount.toLocaleString()} repayment from ${memberName}. Remaining: ₦${remainingBalance.toLocaleString()}`,
  })
}

/**
 * Log savings transactions
 */
export async function logSavingsTransaction(
  organizationId: string,
  userId: string,
  savingsPlanId: string,
  action: "deposit" | "withdrawal",
  amount: number,
  planName: string,
) {
  await logSystemActivity({
    organizationId,
    userType: "member",
    userId,
    action: `savings_${action}`,
    entityType: "savings_plan",
    entityId: savingsPlanId,
    details: `${action === "deposit" ? "Deposited" : "Withdrew"} ₦${amount.toLocaleString()} ${action === "deposit" ? "to" : "from"} ${planName} savings plan`,
  })
}
