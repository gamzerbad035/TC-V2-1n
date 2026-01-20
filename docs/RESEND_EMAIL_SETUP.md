# TrustCoop Email Configuration Guide

This guide explains how to set up and configure email notifications using Resend for the TrustCoop cooperative management system.

## Overview

TrustCoop uses [Resend](https://resend.com) for sending transactional emails including:
- New member registration notifications
- Membership approval/rejection emails
- Loan application notifications
- Loan approval/rejection/disbursement emails
- Deposit confirmations
- Cooperative credentials
- Password reset emails

## Setup Instructions

### 1. Create a Resend Account

1. Go to [resend.com](https://resend.com) and sign up
2. Verify your email address
3. Navigate to the API Keys section

### 2. Generate API Key

1. In the Resend dashboard, go to **API Keys**
2. Click **Create API Key**
3. Name it something like "TrustCoop Production"
4. Select **Full Access** permissions
5. Copy the generated API key (it will only be shown once)

### 3. Add to Environment Variables

Add the following to your v0 project's **Vars** section:

\`\`\`
RESEND_API_KEY=re_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
\`\`\`

### 4. Configure Domain (Production)

For production use, you should verify your domain:

1. In Resend dashboard, go to **Domains**
2. Click **Add Domain**
3. Enter your domain (e.g., `trustcoopapp.com`)
4. Add the DNS records shown to your domain provider
5. Wait for verification (usually 24-48 hours)

### 5. Update Sender Address

Once your domain is verified, update the `BRAND_DOMAIN` in `lib/email.tsx`:

\`\`\`typescript
const BRAND_DOMAIN = "trustcoopapp.com"
\`\`\`

## Email Templates

All email templates are defined in `lib/email.tsx` with the `emailTemplates` object:

| Template | Trigger | Recipient |
|----------|---------|-----------|
| `newMemberRegistration` | Member signs up | Cooperative admin |
| `memberApproved` | Admin approves member | Member |
| `memberRejected` | Admin rejects member | Member |
| `newLoanApplication` | Member applies for loan | Loan officer |
| `loanApproved` | Loan officer approves loan | Member |
| `loanDisbursed` | Loan is disbursed | Member |
| `loanRejected` | Loan is rejected | Member |
| `depositConfirmation` | Deposit is made | Member |
| `cooperativeCredentials` | Cooperative approved | Cooperative admin |
| `passwordReset` | Password reset requested | User |

## Email Threading

The system supports email threading with headers:
- `X-Entity-Ref-ID`: Unique message identifier
- `In-Reply-To`: References previous email in thread
- `References`: Full thread reference chain

To use threading, pass a `threadId` when sending:

\`\`\`typescript
await sendEmail({
  to: "user@example.com",
  subject: "Re: Your Loan Application",
  html: emailContent,
  threadId: "<original-message-id@trustcoopapp.com>"
})
\`\`\`

## Testing

To test email delivery:

1. Ensure `RESEND_API_KEY` is set in your environment
2. Use the Resend test mode (free tier includes test emails)
3. Check Resend dashboard for delivery status and logs

## Troubleshooting

### Emails not sending
- Verify `RESEND_API_KEY` is correctly set
- Check Resend dashboard for error logs
- Ensure sender domain is verified for production

### Emails going to spam
- Verify your sending domain
- Set up SPF, DKIM, and DMARC records
- Use a consistent "from" address

### Rate limits
- Resend free tier: 100 emails/day
- Pro tier: Higher limits available
- Implement queue for bulk emails

## Support

For issues with email delivery, contact:
- Resend support: support@resend.com
- TrustCoop support: support@trustcoopapp.com
