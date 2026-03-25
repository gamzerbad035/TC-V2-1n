import { Resend } from "resend"
import * as React from "react"

const resend = new Resend(process.env.RESEND_API_KEY)

const BRAND_COLOR = "#000080" // Navy blue
const BRAND_NAME = "TrustCoop"
const BRAND_DOMAIN = "trustcoopapp.com"

interface SendEmailParams {
  to: string
  subject: string
  html: string
  threadId?: string
  replyTo?: string
  tags?: { name: string; value: string }[]
}

function generateMessageId(prefix = "msg"): string {
  const timestamp = Date.now()
  const random = Math.random().toString(36).substring(2, 15)
  return `<${prefix}-${timestamp}-${random}@${BRAND_DOMAIN}>`
}

export async function sendEmail({
  to,
  subject,
  html,
  threadId,
  replyTo,
  tags,
}: SendEmailParams): Promise<{ success: boolean; messageId?: string }> {
  try {
    if (!process.env.RESEND_API_KEY) {
      console.error("[v0] RESEND_API_KEY is not set")
      return { success: false }
    }

    const messageId = generateMessageId()

    const headers: Record<string, string> = {
      "X-Entity-Ref-ID": messageId,
    }

    if (threadId) {
      headers["In-Reply-To"] = threadId
      headers["References"] = threadId
    }

    console.log("[v0] Sending email to:", to, "Subject:", subject)

    const { data, error } = await resend.emails.send({
      from: `${BRAND_NAME} <notifications@${BRAND_DOMAIN}>`,
      to: [to],
      subject,
      html,
      replyTo: replyTo || `support@${BRAND_DOMAIN}`,
      headers,
      tags: tags || [{ name: "brand", value: BRAND_NAME.toLowerCase() }],
    })

    if (error) {
      console.error("[v0] Email send error:", error)
      return { success: false }
    }

    console.log("[v0] Email sent successfully, ID:", data?.id)
    return { success: true, messageId: data?.id }
  } catch (error) {
    console.error("[v0] Email error:", error)
    return { success: false }
  }
}

function emailWrapper(content: string, title: string, subtitle?: string): string {
  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>${title}</title>
    </head>
    <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #f5f5f5;">
      <div style="background: linear-gradient(135deg, ${BRAND_COLOR} 0%, #1a1a6b 100%); padding: 30px; border-radius: 12px 12px 0 0; text-align: center;">
        <img src="/images/trust-20coop.png" alt="${BRAND_NAME}" style="height: 50px; margin-bottom: 15px;" />
        <h1 style="color: white; margin: 0; font-size: 24px;">${title}</h1>
        ${subtitle ? `<p style="color: rgba(255,255,255,0.9); margin: 10px 0 0 0;">${subtitle}</p>` : ""}
      </div>
      
      <div style="background: #ffffff; padding: 30px; border: 1px solid #e5e7eb; border-top: none;">
        ${content}
      </div>
      
      <div style="background: #f3f4f6; padding: 20px; border-radius: 0 0 12px 12px; text-align: center; border: 1px solid #e5e7eb; border-top: none;">
        <p style="margin: 0; color: #6b7280; font-size: 14px;">This is an automated notification from ${BRAND_NAME}</p>
        <p style="margin: 10px 0 0 0; color: #9ca3af; font-size: 12px;">© ${new Date().getFullYear()} ${BRAND_NAME}. All rights reserved.</p>
        <p style="margin: 5px 0 0 0; color: #9ca3af; font-size: 11px;">
          <a href="https://${BRAND_DOMAIN}" style="color: ${BRAND_COLOR};">Visit Website</a> | 
          <a href="mailto:support@${BRAND_DOMAIN}" style="color: ${BRAND_COLOR};">Contact Support</a>
        </p>
      </div>
    </body>
    </html>
  `
}

export const emailTemplates = {
  // Member registration confirmation (sent to the member)
  memberRegistrationConfirmation: (data: {
    memberName: string
    cooperativeName: string
    memberId: string
    email: string
  }) => ({
    subject: `[${BRAND_NAME}] Registration Received - ${data.cooperativeName}`,
    html: emailWrapper(
      `
      <p style="margin: 0 0 20px 0; font-size: 16px;">Dear <strong>${data.memberName}</strong>,</p>
      
      <p style="margin: 0 0 20px 0;">Thank you for registering with <strong>${data.cooperativeName}</strong>! Your application has been received and is currently being reviewed by the cooperative administrators.</p>
      
      <div style="background: #f0f9ff; padding: 20px; border-radius: 8px; border: 2px solid ${BRAND_COLOR}; margin: 20px 0; text-align: center;">
        <p style="margin: 0; color: #6b7280; font-size: 14px;">Your Member ID</p>
        <p style="margin: 5px 0 0 0; font-size: 28px; font-weight: bold; color: ${BRAND_COLOR}; font-family: monospace; letter-spacing: 2px;">${data.memberId}</p>
      </div>
      
      <h3 style="margin: 25px 0 15px 0; color: #111827;">What's Next?</h3>
      <ol style="margin: 0; padding-left: 20px; color: #4b5563;">
        <li style="margin-bottom: 8px;">Your application will be reviewed by the cooperative administrators</li>
        <li style="margin-bottom: 8px;">You will receive an email notification once your membership is approved</li>
        <li style="margin-bottom: 8px;">After approval, you can log in and access all member features</li>
      </ol>
      
      <div style="background: #f3f4f6; padding: 15px; border-radius: 8px; margin: 20px 0;">
        <p style="margin: 0; color: #6b7280; font-size: 14px;"><strong>Registration Details:</strong></p>
        <p style="margin: 5px 0 0 0;">Email: ${data.email}</p>
        <p style="margin: 5px 0 0 0;">Cooperative: ${data.cooperativeName}</p>
      </div>
      
      <p style="margin: 20px 0 0 0; color: #6b7280;">If you did not register for this account, please ignore this email.</p>
    `,
      "Registration Received",
      `Welcome to ${data.cooperativeName}`,
    ),
  }),

  // Cooperative registration confirmation (sent to the cooperative applicant)
  cooperativeRegistrationConfirmation: (data: {
    cooperativeName: string
    adminName: string
    cooperativeId: string
    email: string
    planName: string
  }) => ({
    subject: `[${BRAND_NAME}] Your Cooperative Registration - ${data.cooperativeName}`,
    html: emailWrapper(
      `
      <p style="margin: 0 0 20px 0; font-size: 16px;">Dear <strong>${data.adminName}</strong>,</p>
      
      <p style="margin: 0 0 20px 0;">Welcome to ${BRAND_NAME}! Your cooperative <strong>${data.cooperativeName}</strong> has been successfully registered on our platform.</p>
      
      <div style="background: #f0f9ff; padding: 20px; border-radius: 8px; border: 2px solid ${BRAND_COLOR}; margin: 20px 0; text-align: center;">
        <p style="margin: 0; color: #6b7280; font-size: 14px;">Your Cooperative ID</p>
        <p style="margin: 5px 0 0 0; font-size: 28px; font-weight: bold; color: ${BRAND_COLOR}; font-family: monospace; letter-spacing: 2px;">${data.cooperativeId}</p>
      </div>
      
      <div style="background: #f0fdf4; padding: 15px; border-radius: 8px; border: 1px solid #bbf7d0; margin: 20px 0;">
        <p style="margin: 0; color: #166534;"><strong>Subscription Plan:</strong> ${data.planName}</p>
      </div>
      
      <h3 style="margin: 25px 0 15px 0; color: #111827;">Account Details</h3>
      <table style="width: 100%; border-collapse: collapse;">
        <tr>
          <td style="padding: 12px 0; border-bottom: 1px solid #e5e7eb; color: #6b7280;">Admin Email</td>
          <td style="padding: 12px 0; border-bottom: 1px solid #e5e7eb; font-weight: 600;">${data.email}</td>
        </tr>
        <tr>
          <td style="padding: 12px 0; border-bottom: 1px solid #e5e7eb; color: #6b7280;">Cooperative ID</td>
          <td style="padding: 12px 0; border-bottom: 1px solid #e5e7eb; font-family: monospace; font-weight: 600; color: ${BRAND_COLOR};">${data.cooperativeId}</td>
        </tr>
      </table>
      
      <p style="margin: 20px 0;">You will receive your login credentials in a separate email shortly. Use your email address and Cooperative ID to log in to your dashboard.</p>
      
      <div style="margin-top: 30px; text-align: center;">
        <a href="https://${BRAND_DOMAIN}/auth/cooperative" style="display: inline-block; background: ${BRAND_COLOR}; color: white; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: 600;">Go to Login Page</a>
      </div>
    `,
      "Registration Successful!",
      `Welcome to ${BRAND_NAME}`,
    ),
  }),

  // New member registration notification to admin
  newMemberRegistration: (data: {
    cooperativeName: string
    memberName: string
    memberEmail: string
    memberId: string
    memberPhone: string
  }) => ({
    subject: `[${BRAND_NAME}] New Member Registration - ${data.memberName}`,
    html: emailWrapper(
      `
      <h2 style="color: #111827; margin: 0 0 20px 0; font-size: 18px;">New Member Registration</h2>
      <p style="margin: 0 0 20px 0;">A new member has registered with <strong>${data.cooperativeName}</strong> and is awaiting approval.</p>
      
      <table style="width: 100%; border-collapse: collapse;">
        <tr>
          <td style="padding: 12px 0; border-bottom: 1px solid #e5e7eb; color: #6b7280; width: 140px;">Name</td>
          <td style="padding: 12px 0; border-bottom: 1px solid #e5e7eb; font-weight: 600;">${data.memberName}</td>
        </tr>
        <tr>
          <td style="padding: 12px 0; border-bottom: 1px solid #e5e7eb; color: #6b7280;">Email</td>
          <td style="padding: 12px 0; border-bottom: 1px solid #e5e7eb;">${data.memberEmail}</td>
        </tr>
        <tr>
          <td style="padding: 12px 0; border-bottom: 1px solid #e5e7eb; color: #6b7280;">Member ID</td>
          <td style="padding: 12px 0; border-bottom: 1px solid #e5e7eb; font-family: monospace; font-weight: 600; color: ${BRAND_COLOR};">${data.memberId}</td>
        </tr>
        <tr>
          <td style="padding: 12px 0; color: #6b7280;">Phone</td>
          <td style="padding: 12px 0;">${data.memberPhone}</td>
        </tr>
      </table>
      
      <div style="margin-top: 30px; text-align: center;">
        <a href="https://${BRAND_DOMAIN}/auth/cooperative/members" style="display: inline-block; background: ${BRAND_COLOR}; color: white; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: 600;">Review & Approve Member</a>
      </div>
    `,
      "New Member Registration",
      `${data.cooperativeName}`,
    ),
  }),

  // Member approved notification
  memberApproved: (data: {
    memberName: string
    cooperativeName: string
    memberId: string
    loginUrl: string
  }) => ({
    subject: `[${BRAND_NAME}] Welcome to ${data.cooperativeName} - Membership Approved!`,
    html: emailWrapper(
      `
      <p style="margin: 0 0 20px 0; font-size: 16px;">Dear <strong>${data.memberName}</strong>,</p>
      
      <p style="margin: 0 0 20px 0;">🎉 Congratulations! Your membership application has been <strong style="color: #10b981;">approved</strong>. You are now an official member of <strong>${data.cooperativeName}</strong>.</p>
      
      <div style="background: #f0f9ff; padding: 20px; border-radius: 8px; border: 2px solid ${BRAND_COLOR}; margin: 20px 0; text-align: center;">
        <p style="margin: 0; color: #6b7280; font-size: 14px;">Your Member ID</p>
        <p style="margin: 5px 0 0 0; font-size: 28px; font-weight: bold; color: ${BRAND_COLOR}; font-family: monospace; letter-spacing: 2px;">${data.memberId}</p>
      </div>
      
      <p style="margin: 20px 0;">You can now access your member dashboard to:</p>
      <ul style="margin: 0; padding-left: 20px; color: #4b5563;">
        <li style="margin-bottom: 8px;">💰 View your wallet and generate your virtual account number</li>
        <li style="margin-bottom: 8px;">📝 Apply for loans and services</li>
        <li style="margin-bottom: 8px;">📊 Track your contributions and transactions</li>
        <li style="margin-bottom: 8px;">👤 Update your profile information</li>
      </ul>
      
      <div style="margin-top: 30px; text-align: center;">
        <a href="${data.loginUrl}" style="display: inline-block; background: ${BRAND_COLOR}; color: white; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: 600;">Login to Your Dashboard</a>
      </div>
    `,
      "Membership Approved! 🎉",
      `Welcome to ${data.cooperativeName}`,
    ),
  }),

  // Member rejected notification
  memberRejected: (data: {
    memberName: string
    cooperativeName: string
    reason?: string
  }) => ({
    subject: `[${BRAND_NAME}] Membership Application Update - ${data.cooperativeName}`,
    html: emailWrapper(
      `
      <p style="margin: 0 0 20px 0;">Dear <strong>${data.memberName}</strong>,</p>
      
      <p style="margin: 0 0 20px 0;">Thank you for your interest in joining <strong>${data.cooperativeName}</strong>.</p>
      
      <p style="margin: 0 0 20px 0;">Unfortunately, we are unable to approve your membership application at this time.</p>
      
      ${
        data.reason
          ? `
      <div style="background: #fef3c7; padding: 15px; border-radius: 8px; border-left: 4px solid #f59e0b; margin: 20px 0;">
        <p style="margin: 0; color: #92400e;"><strong>Reason:</strong> ${data.reason}</p>
      </div>
      `
          : ""
      }
      
      <p style="margin: 20px 0 0 0;">If you have any questions or believe this was a mistake, please contact the cooperative directly.</p>
    `,
      "Membership Application Update",
      `${data.cooperativeName}`,
    ),
  }),

  // Loan application notification to admin/loan officer
  newLoanApplication: (data: {
    cooperativeName: string
    memberName: string
    memberId: string
    loanAmount: number
    loanType: string
    duration: number
  }) => ({
    subject: `[${BRAND_NAME}] New Loan Application - ${data.memberName}`,
    html: emailWrapper(
      `
      <h2 style="color: #111827; margin: 0 0 20px 0; font-size: 18px;">New Loan Application</h2>
      <p style="margin: 0 0 20px 0;">A member has submitted a new loan application requiring your review.</p>
      
      <table style="width: 100%; border-collapse: collapse;">
        <tr>
          <td style="padding: 12px 0; border-bottom: 1px solid #e5e7eb; color: #6b7280; width: 140px;">Member</td>
          <td style="padding: 12px 0; border-bottom: 1px solid #e5e7eb; font-weight: 600;">${data.memberName}</td>
        </tr>
        <tr>
          <td style="padding: 12px 0; border-bottom: 1px solid #e5e7eb; color: #6b7280;">Member ID</td>
          <td style="padding: 12px 0; border-bottom: 1px solid #e5e7eb; font-family: monospace;">${data.memberId}</td>
        </tr>
        <tr>
          <td style="padding: 12px 0; border-bottom: 1px solid #e5e7eb; color: #6b7280;">Loan Type</td>
          <td style="padding: 12px 0; border-bottom: 1px solid #e5e7eb;">${data.loanType}</td>
        </tr>
        <tr>
          <td style="padding: 12px 0; border-bottom: 1px solid #e5e7eb; color: #6b7280;">Amount</td>
          <td style="padding: 12px 0; border-bottom: 1px solid #e5e7eb; font-weight: 600; color: ${BRAND_COLOR};">₦${data.loanAmount.toLocaleString()}</td>
        </tr>
        <tr>
          <td style="padding: 12px 0; color: #6b7280;">Duration</td>
          <td style="padding: 12px 0;">${data.duration} months</td>
        </tr>
      </table>
      
      <div style="margin-top: 30px; text-align: center;">
        <a href="https://${BRAND_DOMAIN}/staff/loan-management" style="display: inline-block; background: ${BRAND_COLOR}; color: white; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: 600;">Review Loan Application</a>
      </div>
    `,
      "New Loan Application",
      `${data.cooperativeName}`,
    ),
  }),

  // Loan approved notification to member
  loanApproved: (data: {
    memberName: string
    cooperativeName: string
    loanAmount: number
    totalAmount: number
    monthlyPayment: number
    duration: number
  }) => ({
    subject: `[${BRAND_NAME}] Your Loan Has Been Approved!`,
    html: emailWrapper(
      `
      <p style="margin: 0 0 20px 0; font-size: 16px;">Dear <strong>${data.memberName}</strong>,</p>
      
      <p style="margin: 0 0 20px 0;">🎉 Great news! Your loan application has been <strong style="color: #10b981;">approved</strong> by ${data.cooperativeName}.</p>
      
      <div style="background: #f0fdf4; padding: 20px; border-radius: 8px; border: 1px solid #bbf7d0; margin: 20px 0;">
        <h3 style="margin: 0 0 15px 0; color: #166534;">Loan Details</h3>
        <table style="width: 100%;">
          <tr>
            <td style="padding: 8px 0; color: #6b7280;">Principal Amount</td>
            <td style="padding: 8px 0; font-weight: 600; text-align: right;">₦${data.loanAmount.toLocaleString()}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #6b7280;">Total Repayment</td>
            <td style="padding: 8px 0; font-weight: 600; text-align: right;">₦${data.totalAmount.toLocaleString()}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #6b7280;">Monthly Payment</td>
            <td style="padding: 8px 0; font-weight: 600; text-align: right; color: ${BRAND_COLOR};">₦${data.monthlyPayment.toLocaleString()}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #6b7280;">Duration</td>
            <td style="padding: 8px 0; font-weight: 600; text-align: right;">${data.duration} months</td>
          </tr>
        </table>
      </div>
      
      <p style="margin: 20px 0;">Your loan will be disbursed to your registered account shortly. You will receive another notification once the disbursement is complete.</p>
      
      <div style="margin-top: 30px; text-align: center;">
        <a href="https://${BRAND_DOMAIN}/member/loans" style="display: inline-block; background: ${BRAND_COLOR}; color: white; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: 600;">View Loan Details</a>
      </div>
    `,
      "Loan Approved! 🎉",
      `${data.cooperativeName}`,
    ),
  }),

  // Loan disbursed notification
  loanDisbursed: (data: {
    memberName: string
    cooperativeName: string
    loanAmount: number
    disbursementDate: string
  }) => ({
    subject: `[${BRAND_NAME}] Loan Disbursement Complete`,
    html: emailWrapper(
      `
      <p style="margin: 0 0 20px 0; font-size: 16px;">Dear <strong>${data.memberName}</strong>,</p>
      
      <p style="margin: 0 0 20px 0;">✅ Your loan of <strong style="color: ${BRAND_COLOR};">₦${data.loanAmount.toLocaleString()}</strong> has been successfully disbursed to your account.</p>
      
      <div style="background: #f0f9ff; padding: 20px; border-radius: 8px; border: 1px solid #bae6fd; margin: 20px 0; text-align: center;">
        <p style="margin: 0; color: #6b7280; font-size: 14px;">Disbursement Date</p>
        <p style="margin: 5px 0 0 0; font-size: 18px; font-weight: bold; color: ${BRAND_COLOR};">${data.disbursementDate}</p>
      </div>
      
      <p style="margin: 20px 0;">Please ensure timely repayment of your monthly installments to maintain a good credit standing with ${data.cooperativeName}.</p>
      
      <div style="margin-top: 30px; text-align: center;">
        <a href="https://${BRAND_DOMAIN}/member/loans" style="display: inline-block; background: ${BRAND_COLOR}; color: white; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: 600;">View Repayment Schedule</a>
      </div>
    `,
      "Loan Disbursed",
      `${data.cooperativeName}`,
    ),
  }),

  // Loan rejected notification
  loanRejected: (data: {
    memberName: string
    cooperativeName: string
    loanAmount: number
    reason?: string
  }) => ({
    subject: `[${BRAND_NAME}] Loan Application Update`,
    html: emailWrapper(
      `
      <p style="margin: 0 0 20px 0; font-size: 16px;">Dear <strong>${data.memberName}</strong>,</p>
      
      <p style="margin: 0 0 20px 0;">We regret to inform you that your loan application for <strong>₦${data.loanAmount.toLocaleString()}</strong> has not been approved at this time.</p>
      
      ${
        data.reason
          ? `
      <div style="background: #fef3c7; padding: 15px; border-radius: 8px; border-left: 4px solid #f59e0b; margin: 20px 0;">
        <p style="margin: 0; color: #92400e;"><strong>Reason:</strong> ${data.reason}</p>
      </div>
      `
          : ""
      }
      
      <p style="margin: 20px 0;">If you have any questions or would like to discuss this decision, please contact ${data.cooperativeName} directly.</p>
    `,
      "Loan Application Update",
      `${data.cooperativeName}`,
    ),
  }),

  // Password reset (temporary password)
  passwordReset: (data: {
    memberName: string
    cooperativeName: string
    tempPassword: string
    loginUrl: string
  }) => ({
    subject: `[${BRAND_NAME}] Password Reset - ${data.cooperativeName}`,
    html: emailWrapper(
      `
      <p style="margin: 0 0 20px 0; font-size: 16px;">Dear <strong>${data.memberName}</strong>,</p>
      
      <p style="margin: 0 0 20px 0;">You requested a password reset for your account at <strong>${data.cooperativeName}</strong>.</p>
      
      <div style="background: #f0f9ff; padding: 20px; border-radius: 8px; border: 2px solid ${BRAND_COLOR}; margin: 20px 0; text-align: center;">
        <p style="margin: 0; color: #6b7280; font-size: 14px;">Your Temporary Password</p>
        <p style="margin: 10px 0 0 0; font-size: 28px; font-weight: bold; color: ${BRAND_COLOR}; font-family: monospace; letter-spacing: 2px;">${data.tempPassword}</p>
      </div>
      
      <div style="background: #fef3c7; padding: 15px; border-radius: 8px; border-left: 4px solid #f59e0b; margin: 20px 0;">
        <p style="margin: 0; color: #92400e;"><strong>Security Notice:</strong> Please log in and change your password immediately. This temporary password will expire in 1 hour.</p>
      </div>
      
      <p style="margin: 20px 0 0 0; color: #6b7280; font-size: 14px;">If you did not request this password reset, please ignore this email or contact your cooperative administrator.</p>
      
      <div style="margin-top: 30px; text-align: center;">
        <a href="${data.loginUrl}" style="display: inline-block; background: ${BRAND_COLOR}; color: white; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: 600;">Login Now</a>
      </div>
    `,
      "Password Reset",
      `${data.cooperativeName}`,
    ),
  }),

  // Deposit confirmation
  depositConfirmation: (data: {
    memberName: string
    cooperativeName: string
    amount: number
    newBalance: number
    transactionRef: string
  }) => ({
    subject: `[${BRAND_NAME}] Deposit Confirmed - ₦${data.amount.toLocaleString()}`,
    html: emailWrapper(
      `
      <p style="margin: 0 0 20px 0; font-size: 16px;">Dear <strong>${data.memberName}</strong>,</p>
      
      <p style="margin: 0 0 20px 0;">✅ Your deposit has been successfully credited to your wallet.</p>
      
      <div style="background: #f0fdf4; padding: 20px; border-radius: 8px; border: 1px solid #bbf7d0; margin: 20px 0;">
        <table style="width: 100%;">
          <tr>
            <td style="padding: 8px 0; color: #6b7280;">Amount Deposited</td>
            <td style="padding: 8px 0; font-weight: 600; text-align: right; color: #10b981;">+₦${data.amount.toLocaleString()}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #6b7280;">New Balance</td>
            <td style="padding: 8px 0; font-weight: 600; text-align: right; color: ${BRAND_COLOR};">₦${data.newBalance.toLocaleString()}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #6b7280;">Reference</td>
            <td style="padding: 8px 0; font-family: monospace; text-align: right;">${data.transactionRef}</td>
          </tr>
        </table>
      </div>
      
      <div style="margin-top: 30px; text-align: center;">
        <a href="https://${BRAND_DOMAIN}/member/wallet" style="display: inline-block; background: ${BRAND_COLOR}; color: white; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: 600;">View Wallet</a>
      </div>
    `,
      "Deposit Confirmed ✅",
      `${data.cooperativeName}`,
    ),
  }),

  // Cooperative registration credentials
  cooperativeCredentials: (data: {
    adminName: string
    cooperativeName: string
    cooperativeId: string
    email: string
    temporaryPassword: string
    loginUrl: string
  }) => ({
    subject: `[${BRAND_NAME}] Welcome! Your Cooperative Has Been Approved`,
    html: emailWrapper(
      `
      <p style="margin: 0 0 20px 0; font-size: 16px;">Dear <strong>${data.adminName}</strong>,</p>
      
      <p style="margin: 0 0 20px 0;">🎉 Congratulations! Your cooperative <strong>${data.cooperativeName}</strong> has been approved and is now active on ${BRAND_NAME}!</p>
      
      <div style="background: #f0f9ff; padding: 20px; border-radius: 8px; border: 2px solid ${BRAND_COLOR}; margin: 20px 0;">
        <h3 style="margin: 0 0 15px 0; color: ${BRAND_COLOR};">Your Login Credentials</h3>
        <table style="width: 100%;">
          <tr>
            <td style="padding: 10px 0; border-bottom: 1px solid #e5e7eb; color: #6b7280;">Email</td>
            <td style="padding: 10px 0; border-bottom: 1px solid #e5e7eb; font-weight: 600;">${data.email}</td>
          </tr>
          <tr>
            <td style="padding: 10px 0; border-bottom: 1px solid #e5e7eb; color: #6b7280;">Cooperative ID</td>
            <td style="padding: 10px 0; border-bottom: 1px solid #e5e7eb; font-family: monospace; font-weight: 600; color: ${BRAND_COLOR};">${data.cooperativeId}</td>
          </tr>
          <tr>
            <td style="padding: 10px 0; color: #6b7280;">Temporary Password</td>
            <td style="padding: 10px 0; font-family: monospace; font-weight: 600; background: #fef3c7; padding: 5px 10px; border-radius: 4px;">${data.temporaryPassword}</td>
          </tr>
        </table>
      </div>
      
      <div style="background: #fef3c7; padding: 15px; border-radius: 8px; border-left: 4px solid #f59e0b; margin: 20px 0;">
        <p style="margin: 0; color: #92400e;"><strong>⚠️ Security Notice:</strong> Please change your password immediately after your first login.</p>
      </div>
      
      <h3 style="margin: 25px 0 15px 0;">Getting Started</h3>
      <ol style="margin: 0; padding-left: 20px; color: #4b5563;">
        <li style="margin-bottom: 8px;">Login using your email and Cooperative ID</li>
        <li style="margin-bottom: 8px;">Change your temporary password</li>
        <li style="margin-bottom: 8px;">Complete your organization profile</li>
        <li style="margin-bottom: 8px;">Add staff members (loan officers, auditors)</li>
        <li style="margin-bottom: 8px;">Start inviting members to join</li>
      </ol>
      
      <div style="margin-top: 30px; text-align: center;">
        <a href="${data.loginUrl}" style="display: inline-block; background: ${BRAND_COLOR}; color: white; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: 600;">Login to Dashboard</a>
      </div>
    `,
      "Welcome to TrustCoop! 🎉",
      `Your cooperative is now active`,
    ),
  }),

  // Cooperative application rejected
  cooperativeRejected: (data: {
    cooperativeName: string
    reason: string
    contactEmail: string
  }) => ({
    subject: `[${BRAND_NAME}] Cooperative Application Update`,
    html: emailWrapper(
      `
      <p style="margin: 0 0 20px 0; font-size: 16px;">Dear ${data.cooperativeName} Team,</p>
      
      <p style="margin: 0 0 20px 0;">Thank you for your interest in joining ${BRAND_NAME} as a cooperative partner.</p>
      
      <p style="margin: 0 0 20px 0;">After careful review, we regret to inform you that we are unable to approve your cooperative application at this time.</p>
      
      <div style="background: #fef3c7; padding: 20px; border-radius: 8px; border-left: 4px solid #f59e0b; margin: 20px 0;">
        <h3 style="margin: 0 0 10px 0; color: #92400e;">Reason for Rejection</h3>
        <p style="margin: 0; color: #92400e;">${data.reason}</p>
      </div>
      
      <p style="margin: 20px 0;">If you believe this decision was made in error or if you would like to provide additional information, please feel free to contact us.</p>
      
      <div style="margin-top: 30px; text-align: center;">
        <a href="mailto:${data.contactEmail}" style="display: inline-block; background: ${BRAND_COLOR}; color: white; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: 600;">Contact Support</a>
      </div>
      
      <p style="margin: 30px 0 0 0; color: #6b7280; font-size: 14px;">We appreciate your interest in ${BRAND_NAME} and wish you the best in your cooperative endeavors.</p>
    `,
      "Application Update",
      `${BRAND_NAME}`,
    ),
  }),

  // Password reset
  passwordReset: (data: {
    name: string
    resetLink: string
    expiresIn: string
  }) => ({
    subject: `[${BRAND_NAME}] Password Reset Request`,
    html: emailWrapper(
      `
      <p style="margin: 0 0 20px 0; font-size: 16px;">Dear <strong>${data.name}</strong>,</p>
      
      <p style="margin: 0 0 20px 0;">We received a request to reset your password. Click the button below to create a new password:</p>
      
      <div style="margin: 30px 0; text-align: center;">
        <a href="${data.resetLink}" style="display: inline-block; background: ${BRAND_COLOR}; color: white; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: 600;">Reset Password</a>
      </div>
      
      <p style="margin: 20px 0; color: #6b7280; font-size: 14px;">This link will expire in ${data.expiresIn}.</p>
      
      <div style="background: #fef3c7; padding: 15px; border-radius: 8px; border-left: 4px solid #f59e0b; margin: 20px 0;">
        <p style="margin: 0; color: #92400e;"><strong>Didn't request this?</strong> If you didn't request a password reset, please ignore this email or contact support if you have concerns.</p>
      </div>
    `,
      "Password Reset Request",
      "",
    ),
  }),

  // Member login notification
  memberLoginNotification: (data: {
    name: string
    loginTime: string
    ipAddress?: string
    location?: string
  }) => ({
    subject: `[${BRAND_NAME}] New Login to Your Account`,
    html: emailWrapper(
      `
      <p style="margin: 0 0 20px 0; font-size: 16px;">Dear <strong>${data.name}</strong>,</p>
      
      <p style="margin: 0 0 20px 0;">We detected a new login to your account:</p>
      
      <div style="background: #f3f4f6; padding: 20px; border-radius: 8px; margin: 20px 0;">
        <p style="margin: 0 0 10px 0;"><strong>Time:</strong> ${data.loginTime}</p>
        ${data.ipAddress ? `<p style="margin: 0 0 10px 0;"><strong>IP Address:</strong> ${data.ipAddress}</p>` : ""}
        ${data.location ? `<p style="margin: 0;"><strong>Location:</strong> ${data.location}</p>` : ""}
      </div>
      
      <div style="background: #fee2e2; padding: 15px; border-radius: 8px; border-left: 4px solid #ef4444; margin: 20px 0;">
        <p style="margin: 0; color: #991b1b;"><strong>Wasn't you?</strong> If this login wasn't you, please contact your cooperative administrator immediately to secure your account.</p>
      </div>
    `,
      "New Login Detected",
      "",
    ),
  }),

  // Loan approval notification
  loanApprovalNotification: (data: {
    name: string
    loanAmount: string
    loanType: string
    approvalDate: string
    duration: string
    interestRate: string
  }) => ({
    subject: `[${BRAND_NAME}] Your Loan Application Has Been Approved!`,
    html: emailWrapper(
      `
      <p style="margin: 0 0 20px 0; font-size: 16px;">Dear <strong>${data.name}</strong>,</p>
      
      <div style="background: #d1fae5; padding: 20px; border-radius: 8px; border-left: 4px solid #10b981; margin: 20px 0;">
        <p style="margin: 0; color: #065f46; font-size: 18px;"><strong>Congratulations! Your loan application has been approved!</strong></p>
      </div>
      
      <p style="margin: 0 0 20px 0;">Here are your loan details:</p>
      
      <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
        <tr style="background: #f9fafb;">
          <td style="padding: 12px; border: 1px solid #e5e7eb;"><strong>Loan Type</strong></td>
          <td style="padding: 12px; border: 1px solid #e5e7eb;">${data.loanType}</td>
        </tr>
        <tr>
          <td style="padding: 12px; border: 1px solid #e5e7eb;"><strong>Amount</strong></td>
          <td style="padding: 12px; border: 1px solid #e5e7eb; color: ${BRAND_COLOR}; font-size: 18px;"><strong>${data.loanAmount}</strong></td>
        </tr>
        <tr style="background: #f9fafb;">
          <td style="padding: 12px; border: 1px solid #e5e7eb;"><strong>Interest Rate</strong></td>
          <td style="padding: 12px; border: 1px solid #e5e7eb;">${data.interestRate}</td>
        </tr>
        <tr>
          <td style="padding: 12px; border: 1px solid #e5e7eb;"><strong>Duration</strong></td>
          <td style="padding: 12px; border: 1px solid #e5e7eb;">${data.duration}</td>
        </tr>
        <tr style="background: #f9fafb;">
          <td style="padding: 12px; border: 1px solid #e5e7eb;"><strong>Approval Date</strong></td>
          <td style="padding: 12px; border: 1px solid #e5e7eb;">${data.approvalDate}</td>
        </tr>
      </table>
      
      <p style="margin: 20px 0;">Your loan will be disbursed shortly. You'll receive another notification once the funds have been transferred.</p>
    `,
      "Loan Approved!",
      "Your loan application has been approved",
    ),
  }),

  // Loan disbursement notification
  loanDisbursementNotification: (data: {
    name: string
    loanAmount: string
    accountNumber?: string
    bankName?: string
    disbursementDate: string
    loanType: string
  }) => ({
    subject: `[${BRAND_NAME}] Your Loan Has Been Disbursed!`,
    html: emailWrapper(
      `
      <p style="margin: 0 0 20px 0; font-size: 16px;">Dear <strong>${data.name}</strong>,</p>
      
      <div style="background: #dbeafe; padding: 20px; border-radius: 8px; border-left: 4px solid #3b82f6; margin: 20px 0;">
        <p style="margin: 0; color: #1e40af; font-size: 18px;"><strong>Your loan has been disbursed!</strong></p>
      </div>
      
      <p style="margin: 0 0 20px 0;"><strong>${data.loanAmount}</strong> has been transferred to ${data.accountNumber ? `account ${data.accountNumber}` : "your wallet"}.</p>
      
      <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
        <tr style="background: #f9fafb;">
          <td style="padding: 12px; border: 1px solid #e5e7eb;"><strong>Loan Type</strong></td>
          <td style="padding: 12px; border: 1px solid #e5e7eb;">${data.loanType}</td>
        </tr>
        <tr>
          <td style="padding: 12px; border: 1px solid #e5e7eb;"><strong>Amount Disbursed</strong></td>
          <td style="padding: 12px; border: 1px solid #e5e7eb; color: ${BRAND_COLOR}; font-size: 18px;"><strong>${data.loanAmount}</strong></td>
        </tr>
        ${
          data.accountNumber
            ? `
        <tr style="background: #f9fafb;">
          <td style="padding: 12px; border: 1px solid #e5e7eb;"><strong>Account Number</strong></td>
          <td style="padding: 12px; border: 1px solid #e5e7eb;">${data.accountNumber}</td>
        </tr>`
            : ""
        }
        ${
          data.bankName
            ? `
        <tr>
          <td style="padding: 12px; border: 1px solid #e5e7eb;"><strong>Bank</strong></td>
          <td style="padding: 12px; border: 1px solid #e5e7eb;">${data.bankName}</td>
        </tr>`
            : ""
        }
        <tr style="background: #f9fafb;">
          <td style="padding: 12px; border: 1px solid #e5e7eb;"><strong>Disbursement Date</strong></td>
          <td style="padding: 12px; border: 1px solid #e5e7eb;">${data.disbursementDate}</td>
        </tr>
      </table>
      
      <p style="margin: 20px 0;">Please ensure you make timely repayments according to your repayment schedule.</p>
    `,
      "Loan Disbursed!",
      "Your funds have been transferred",
    ),
  }),

  // Repayment reminder
  repaymentReminderNotification: (data: {
    name: string
    loanAmount: string
    dueDate: string
    amountDue: string
    remainingBalance: string
    daysUntilDue: number
  }) => ({
    subject: `[${BRAND_NAME}] ${data.daysUntilDue <= 0 ? "URGENT: " : ""}Loan Repayment ${data.daysUntilDue <= 0 ? "Overdue" : "Reminder"}`,
    html: emailWrapper(
      `
      <p style="margin: 0 0 20px 0; font-size: 16px;">Dear <strong>${data.name}</strong>,</p>
      
      <div style="background: ${data.daysUntilDue <= 0 ? "#fee2e2" : "#fef3c7"}; padding: 20px; border-radius: 8px; border-left: 4px solid ${data.daysUntilDue <= 0 ? "#ef4444" : "#f59e0b"}; margin: 20px 0;">
        <p style="margin: 0; color: ${data.daysUntilDue <= 0 ? "#991b1b" : "#92400e"}; font-size: 18px;">
          <strong>${data.daysUntilDue <= 0 ? "Your loan repayment is overdue!" : `Your loan repayment is due in ${data.daysUntilDue} day${data.daysUntilDue === 1 ? "" : "s"}`}</strong>
        </p>
      </div>
      
      <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
        <tr style="background: #f9fafb;">
          <td style="padding: 12px; border: 1px solid #e5e7eb;"><strong>Due Date</strong></td>
          <td style="padding: 12px; border: 1px solid #e5e7eb; color: ${data.daysUntilDue <= 0 ? "#ef4444" : "#000"};">${data.dueDate}</td>
        </tr>
        <tr>
          <td style="padding: 12px; border: 1px solid #e5e7eb;"><strong>Amount Due</strong></td>
          <td style="padding: 12px; border: 1px solid #e5e7eb; color: ${BRAND_COLOR}; font-size: 18px;"><strong>${data.amountDue}</strong></td>
        </tr>
        <tr style="background: #f9fafb;">
          <td style="padding: 12px; border: 1px solid #e5e7eb;"><strong>Total Loan Amount</strong></td>
          <td style="padding: 12px; border: 1px solid #e5e7eb;">${data.loanAmount}</td>
        </tr>
        <tr>
          <td style="padding: 12px; border: 1px solid #e5e7eb;"><strong>Remaining Balance</strong></td>
          <td style="padding: 12px; border: 1px solid #e5e7eb;">${data.remainingBalance}</td>
        </tr>
      </table>
      
      <p style="margin: 20px 0;">
        ${
          data.daysUntilDue <= 0
            ? "Please make your payment immediately to avoid penalties."
            : "Please ensure you have sufficient funds in your wallet for automatic deduction."
        }
      </p>
      
      <div style="margin-top: 30px; text-align: center;">
        <a href="${process.env.NEXT_PUBLIC_SITE_URL}/member/finance" style="display: inline-block; background: ${BRAND_COLOR}; color: white; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: 600;">View Loan Details</a>
      </div>
    `,
      `Repayment ${data.daysUntilDue <= 0 ? "Overdue" : "Reminder"}`,
      `${data.amountDue} due ${data.daysUntilDue <= 0 ? "now" : `in ${data.daysUntilDue} days`}`,
    ),
  }),

  // Repayment processed notification
  repaymentProcessedNotification: (data: {
    name: string
    amountPaid: string
    paymentDate: string
    remainingBalance: string
    nextDueDate?: string
  }) => ({
    subject: `[${BRAND_NAME}] Repayment Processed Successfully`,
    html: emailWrapper(
      `
      <p style="margin: 0 0 20px 0; font-size: 16px;">Dear <strong>${data.name}</strong>,</p>
      
      <div style="background: #d1fae5; padding: 20px; border-radius: 8px; border-left: 4px solid #10b981; margin: 20px 0;">
        <p style="margin: 0; color: #065f46; font-size: 18px;"><strong>Your loan repayment has been processed successfully!</strong></p>
      </div>
      
      <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
        <tr style="background: #f9fafb;">
          <td style="padding: 12px; border: 1px solid #e5e7eb;"><strong>Amount Paid</strong></td>
          <td style="padding: 12px; border: 1px solid #e5e7eb; color: ${BRAND_COLOR}; font-size: 18px;"><strong>${data.amountPaid}</strong></td>
        </tr>
        <tr>
          <td style="padding: 12px; border: 1px solid #e5e7eb;"><strong>Payment Date</strong></td>
          <td style="padding: 12px; border: 1px solid #e5e7eb;">${data.paymentDate}</td>
        </tr>
        <tr style="background: #f9fafb;">
          <td style="padding: 12px; border: 1px solid #e5e7eb;"><strong>Remaining Balance</strong></td>
          <td style="padding: 12px; border: 1px solid #e5e7eb;">${data.remainingBalance}</td>
        </tr>
        ${
          data.nextDueDate
            ? `
        <tr>
          <td style="padding: 12px; border: 1px solid #e5e7eb;"><strong>Next Due Date</strong></td>
          <td style="padding: 12px; border: 1px solid #e5e7eb;">${data.nextDueDate}</td>
        </tr>`
            : ""
        }
      </table>
      
      <p style="margin: 20px 0;">
        ${data.remainingBalance === "₦0.00" ? "Congratulations! Your loan has been fully paid off." : "Thank you for your timely payment."}
      </p>
    `,
      "Repayment Processed",
      "Your payment was successful",
    ),
  }),

  // Savings deposit notification
  savingsDepositNotification: (data: {
    name: string
    amount: string
    planName: string
    currentBalance: string
    transactionDate: string
  }) => ({
    subject: `[${BRAND_NAME}] Savings Deposit Confirmed`,
    html: emailWrapper(
      `
      <p style="margin: 0 0 20px 0; font-size: 16px;">Dear <strong>${data.name}</strong>,</p>
      
      <div style="background: #d1fae5; padding: 20px; border-radius: 8px; border-left: 4px solid #10b981; margin: 20px 0;">
        <p style="margin: 0; color: #065f46; font-size: 18px;"><strong>Your savings deposit was successful!</strong></p>
      </div>
      
      <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
        <tr style="background: #f9fafb;">
          <td style="padding: 12px; border: 1px solid #e5e7eb;"><strong>Savings Plan</strong></td>
          <td style="padding: 12px; border: 1px solid #e5e7eb;">${data.planName}</td>
        </tr>
        <tr>
          <td style="padding: 12px; border: 1px solid #e5e7eb;"><strong>Amount Deposited</strong></td>
          <td style="padding: 12px; border: 1px solid #e5e7eb; color: ${BRAND_COLOR}; font-size: 18px;"><strong>${data.amount}</strong></td>
        </tr>
        <tr style="background: #f9fafb;">
          <td style="padding: 12px; border: 1px solid #e5e7eb;"><strong>Current Balance</strong></td>
          <td style="padding: 12px; border: 1px solid #e5e7eb;">${data.currentBalance}</td>
        </tr>
        <tr>
          <td style="padding: 12px; border: 1px solid #e5e7eb;"><strong>Transaction Date</strong></td>
          <td style="padding: 12px; border: 1px solid #e5e7eb;">${data.transactionDate}</td>
        </tr>
      </table>
      
      <p style="margin: 20px 0;">Keep up the great work saving towards your goals!</p>
    `,
      "Savings Deposit Confirmed",
      "Your deposit was successful",
    ),
  }),

  // Withdrawal request notification
  withdrawalRequestNotification: (data: {
    name: string
    amount: string
    planName: string
    reason: string
    requestDate: string
  }) => ({
    subject: `[${BRAND_NAME}] Withdrawal Request Received`,
    html: emailWrapper(
      `
      <p style="margin: 0 0 20px 0; font-size: 16px;">Dear <strong>${data.name}</strong>,</p>
      
      <div style="background: #dbeafe; padding: 20px; border-radius: 8px; border-left: 4px solid #3b82f6; margin: 20px 0;">
        <p style="margin: 0; color: #1e40af; font-size: 18px;"><strong>Your withdrawal request has been received</strong></p>
      </div>
      
      <p style="margin: 0 0 20px 0;">Your withdrawal request is now pending review by your cooperative administrator.</p>
      
      <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
        <tr style="background: #f9fafb;">
          <td style="padding: 12px; border: 1px solid #e5e7eb;"><strong>Savings Plan</strong></td>
          <td style="padding: 12px; border: 1px solid #e5e7eb;">${data.planName}</td>
        </tr>
        <tr>
          <td style="padding: 12px; border: 1px solid #e5e7eb;"><strong>Requested Amount</strong></td>
          <td style="padding: 12px; border: 1px solid #e5e7eb; color: ${BRAND_COLOR}; font-size: 18px;"><strong>${data.amount}</strong></td>
        </tr>
        <tr style="background: #f9fafb;">
          <td style="padding: 12px; border: 1px solid #e5e7eb;"><strong>Reason</strong></td>
          <td style="padding: 12px; border: 1px solid #e5e7eb;">${data.reason}</td>
        </tr>
        <tr>
          <td style="padding: 12px; border: 1px solid #e5e7eb;"><strong>Request Date</strong></td>
          <td style="padding: 12px; border: 1px solid #e5e7eb;">${data.requestDate}</td>
        </tr>
      </table>
      
      <p style="margin: 20px 0;">You'll receive another notification once your request has been reviewed.</p>
    `,
      "Withdrawal Request Received",
      "Your request is pending review",
    ),
  }),
}

// React Email Components for Repayment Notifications
export interface RepaymentSuccessEmailProps {
  memberName: string
  paymentAmount: number
  remainingBalance: number
  paidDate: string
  nextPaymentDate?: string
}

export interface RepaymentFailedEmailProps {
  memberName: string
  loanAmount: number
  paymentAmount: number
  walletBalance: number
  requiredAmount: number
}

export function RepaymentSuccessEmail({
  memberName,
  paymentAmount,
  remainingBalance,
  paidDate,
  nextPaymentDate,
}: RepaymentSuccessEmailProps) {
  return (
    <div>
      <h2>Repayment Successful</h2>
      <p>Dear {memberName},</p>
      <p>Your loan repayment of ₦{paymentAmount.toLocaleString()} has been processed successfully.</p>
      <p>
        <strong>Payment Amount:</strong> ₦{paymentAmount.toLocaleString()}
      </p>
      <p>
        <strong>Remaining Balance:</strong> ₦{remainingBalance.toLocaleString()}
      </p>
      <p>
        <strong>Payment Date:</strong> {paidDate}
      </p>
      {nextPaymentDate && (
        <p>
          <strong>Next Payment Date:</strong> {nextPaymentDate}
        </p>
      )}
      <p>Thank you for your timely payment.</p>
    </div>
  )
}

export function RepaymentFailedEmail({
  memberName,
  loanAmount,
  paymentAmount,
  walletBalance,
  requiredAmount,
}: RepaymentFailedEmailProps) {
  return (
    <div>
      <h2>Repayment Failed - Insufficient Funds</h2>
      <p>Dear {memberName},</p>
      <p>We attempted to process your loan repayment but there were insufficient funds in your wallet.</p>
      <p>
        <strong>Loan Amount:</strong> ₦{loanAmount.toLocaleString()}
      </p>
      <p>
        <strong>Payment Required:</strong> ₦{paymentAmount.toLocaleString()}
      </p>
      <p>
        <strong>Current Wallet Balance:</strong> ₦{walletBalance.toLocaleString()}
      </p>
      <p>
        <strong>Additional Amount Needed:</strong> ₦{requiredAmount.toLocaleString()}
      </p>
      <p>Please top up your wallet to complete the repayment.</p>
    </div>
  )
}
