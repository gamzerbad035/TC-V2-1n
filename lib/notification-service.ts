import { sendEmail } from "@/lib/email"
import { logSystemActivity, logLoginAttempt } from "@/lib/audit-logger"
import type { SupabaseClient } from "@supabase/supabase-js"

/**
 * Comprehensive notification service that combines email notifications with audit logging
 */

// Login notification
export async function notifyMemberLogin(
  organizationId: string,
  memberId: string,
  memberName: string,
  memberEmail: string,
  ipAddress?: string,
  userAgent?: string,
) {
  try {
    // Log the login
    await logLoginAttempt(organizationId, "member", memberEmail, "success", ipAddress, userAgent)

    // Send email notification
    await sendEmail({
      to: memberEmail,
      ...require("@/lib/email").emailTemplates.memberLoginNotification({
        name: memberName,
        loginTime: new Date().toLocaleString(),
        ipAddress,
      }),
    })

    console.log("[v0] Login notification sent to:", memberEmail)
  } catch (error) {
    console.error("[v0] Failed to send login notification:", error)
  }
}

// Loan approval notification
export async function notifyLoanApproval(
  organizationId: string,
  memberId: string,
  memberName: string,
  memberEmail: string,
  loanId: string,
  loanAmount: number,
  loanType: string,
  interestRate: number,
  durationMonths: number,
  approvedBy: string,
  supabase?: SupabaseClient,
) {
  try {
    // Log the approval
    await logSystemActivity(
      {
        organizationId,
        userType: "staff",
        userId: approvedBy,
        action: "loan_approved",
        entityType: "loan",
        entityId: loanId,
        details: `Approved ₦${loanAmount.toLocaleString()} loan for ${memberName}`,
      },
      supabase,
    )

    // Send email notification
    await sendEmail({
      to: memberEmail,
      ...require("@/lib/email").emailTemplates.loanApprovalNotification({
        name: memberName,
        loanAmount: `₦${loanAmount.toLocaleString()}`,
        loanType,
        approvalDate: new Date().toLocaleDateString(),
        duration: `${durationMonths} months`,
        interestRate: `${interestRate}%`,
      }),
    })

    console.log("[v0] Loan approval notification sent to:", memberEmail)
  } catch (error) {
    console.error("[v0] Failed to send loan approval notification:", error)
  }
}

// Loan disbursement notification
export async function notifyLoanDisbursement(
  organizationId: string,
  memberId: string,
  memberName: string,
  memberEmail: string,
  loanId: string,
  loanAmount: number,
  loanType: string,
  accountNumber?: string,
  bankName?: string,
  disbursedBy?: string,
  supabase?: SupabaseClient,
) {
  try {
    // Log the disbursement
    await logSystemActivity(
      {
        organizationId,
        userType: disbursedBy ? "staff" : "system",
        userId: disbursedBy || "system",
        action: "loan_disbursed",
        entityType: "loan",
        entityId: loanId,
        details: `Disbursed ₦${loanAmount.toLocaleString()} to ${memberName}${accountNumber ? ` (Account: ${accountNumber})` : ""}`,
      },
      supabase,
    )

    // Send email notification
    await sendEmail({
      to: memberEmail,
      ...require("@/lib/email").emailTemplates.loanDisbursementNotification({
        name: memberName,
        loanAmount: `₦${loanAmount.toLocaleString()}`,
        accountNumber,
        bankName,
        disbursementDate: new Date().toLocaleDateString(),
        loanType,
      }),
    })

    console.log("[v0] Loan disbursement notification sent to:", memberEmail)
  } catch (error) {
    console.error("[v0] Failed to send loan disbursement notification:", error)
  }
}

// Repayment reminder notification
export async function notifyRepaymentReminder(
  memberName: string,
  memberEmail: string,
  loanAmount: number,
  dueDate: Date,
  amountDue: number,
  remainingBalance: number,
) {
  try {
    const now = new Date()
    const daysUntilDue = Math.ceil((dueDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))

    await sendEmail({
      to: memberEmail,
      ...require("@/lib/email").emailTemplates.repaymentReminderNotification({
        name: memberName,
        loanAmount: `₦${loanAmount.toLocaleString()}`,
        dueDate: dueDate.toLocaleDateString(),
        amountDue: `₦${amountDue.toLocaleString()}`,
        remainingBalance: `₦${remainingBalance.toLocaleString()}`,
        daysUntilDue,
      }),
    })

    console.log("[v0] Repayment reminder sent to:", memberEmail)
  } catch (error) {
    console.error("[v0] Failed to send repayment reminder:", error)
  }
}

// Repayment processed notification
export async function notifyRepaymentProcessed(
  organizationId: string,
  memberName: string,
  memberEmail: string,
  loanId: string,
  amountPaid: number,
  remainingBalance: number,
  nextDueDate?: Date,
  supabase?: SupabaseClient,
) {
  try {
    // Log the repayment
    await logSystemActivity(
      {
        organizationId,
        userType: "system",
        userId: "system",
        action: "repayment_processed",
        entityType: "loan",
        entityId: loanId,
        details: `Processed ₦${amountPaid.toLocaleString()} repayment from ${memberName}. Remaining: ₦${remainingBalance.toLocaleString()}`,
      },
      supabase,
    )

    await sendEmail({
      to: memberEmail,
      ...require("@/lib/email").emailTemplates.repaymentProcessedNotification({
        name: memberName,
        amountPaid: `₦${amountPaid.toLocaleString()}`,
        paymentDate: new Date().toLocaleDateString(),
        remainingBalance: `₦${remainingBalance.toLocaleString()}`,
        nextDueDate: nextDueDate?.toLocaleDateString(),
      }),
    })

    console.log("[v0] Repayment processed notification sent to:", memberEmail)
  } catch (error) {
    console.error("[v0] Failed to send repayment processed notification:", error)
  }
}

// Savings deposit notification
export async function notifySavingsDeposit(
  organizationId: string,
  memberId: string,
  memberName: string,
  memberEmail: string,
  planId: string,
  planName: string,
  amount: number,
  currentBalance: number,
  supabase?: SupabaseClient,
) {
  try {
    // Log the deposit
    await logSystemActivity(
      {
        organizationId,
        userType: "member",
        userId: memberId,
        action: "savings_deposit",
        entityType: "savings_plan",
        entityId: planId,
        details: `Deposited ₦${amount.toLocaleString()} to ${planName}`,
      },
      supabase,
    )

    await sendEmail({
      to: memberEmail,
      ...require("@/lib/email").emailTemplates.savingsDepositNotification({
        name: memberName,
        amount: `₦${amount.toLocaleString()}`,
        planName,
        currentBalance: `₦${currentBalance.toLocaleString()}`,
        transactionDate: new Date().toLocaleDateString(),
      }),
    })

    console.log("[v0] Savings deposit notification sent to:", memberEmail)
  } catch (error) {
    console.error("[v0] Failed to send savings deposit notification:", error)
  }
}

// Withdrawal request notification
export async function notifyWithdrawalRequest(
  organizationId: string,
  memberId: string,
  memberName: string,
  memberEmail: string,
  planId: string,
  planName: string,
  amount: number,
  reason: string,
  supabase?: SupabaseClient,
) {
  try {
    // Log the withdrawal request
    await logSystemActivity(
      {
        organizationId,
        userType: "member",
        userId: memberId,
        action: "withdrawal_request_created",
        entityType: "savings_plan",
        entityId: planId,
        details: `Requested ₦${amount.toLocaleString()} withdrawal from ${planName}. Reason: ${reason}`,
      },
      supabase,
    )

    await sendEmail({
      to: memberEmail,
      ...require("@/lib/email").emailTemplates.withdrawalRequestNotification({
        name: memberName,
        amount: `₦${amount.toLocaleString()}`,
        planName,
        reason,
        requestDate: new Date().toLocaleDateString(),
      }),
    })

    console.log("[v0] Withdrawal request notification sent to:", memberEmail)
  } catch (error) {
    console.error("[v0] Failed to send withdrawal request notification:", error)
  }
}
