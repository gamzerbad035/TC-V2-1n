# TrustCoop Email Configuration Guide

## Overview

TrustCoop uses Resend for transactional emails. Email notifications are sent for:
- Cooperative registration confirmations
- Member registration/approval notifications
- Loan application updates
- Deposit confirmations

## Setup Instructions

### 1. Get Resend API Key

1. Sign up at [resend.com](https://resend.com)
2. Create a new API key from the dashboard
3. Add the key to your environment variables

### 2. Environment Variable

Add to your Vercel project (or `.env.local` for development):

\`\`\`
RESEND_API_KEY=re_xxxxxxxxxx
\`\`\`

### 3. Domain Verification (Production)

For production emails from `notifications@trustcoopapp.com`:

1. Go to Resend Dashboard > Domains
2. Add `trustcoopapp.com`
3. Add the required DNS records:
   - SPF record
   - DKIM records
   - MX record (optional, for receiving replies)
4. Wait for verification (usually 24-48 hours)

### 4. Testing

During development, Resend will send emails but they may go to spam.
Check the Resend dashboard for delivery logs.

## Fallback Behavior

If `RESEND_API_KEY` is not set or email fails:
- Credentials are logged to the server console
- The registration still succeeds
- Admin can manually share credentials

## Email Templates

Located in `lib/email.tsx`:
- `cooperativeCredentials` - Sent on registration approval
- `newMemberRegistration` - Sent to admin when member registers
- `memberApproved` - Sent to member when approved
- `loanApproved` / `loanRejected` - Loan status updates
- `depositConfirmation` - Deposit success notification

## Troubleshooting

### Emails not sending?

1. Check `RESEND_API_KEY` is set in Vercel environment variables
2. Check Resend dashboard for API errors
3. Check server logs for `[v0] Email` messages
4. Verify domain is properly configured for production

### Emails going to spam?

1. Complete domain verification in Resend
2. Add SPF, DKIM, and DMARC records
3. Ensure "from" address matches verified domain
