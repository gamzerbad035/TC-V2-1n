# TrustCoop Account Number System

## Overview

TrustCoop uses an **alphanumeric internal account number system** that is automatically generated during member registration. This document explains the account number format, generation process, and how transactions are tracked.

## Account Number Format

Account numbers in TrustCoop follow this format:

\`\`\`
TC + [ORG_PREFIX] + [TIMESTAMP] + [RANDOM]
\`\`\`

### Components:

1. **TC** - TrustCoop prefix (2 characters)
2. **ORG_PREFIX** - First 4 characters of the organization ID (alphanumeric)
3. **TIMESTAMP** - Last 6 digits of the current timestamp
4. **RANDOM** - 4-digit random number

### Example:
\`\`\`
TCABCD123456
\`\`\`

**Note:** Account numbers **DO include letters** (the TC prefix and organization ID portion).

## Account Generation Process

### Automatic Generation During Registration

When a member registers (either via self-registration or admin creation):

1. The system calls `generateAccountNumber(organizationId)`
2. A unique 10-12 character alphanumeric code is generated
3. The account number is stored in `members.virtual_account_number`
4. The bank name is set to "TrustCoop Bank"
5. The account name is set to the member's full name

### Code Reference:

\`\`\`typescript
function generateAccountNumber(organizationId: string): string {
  const prefix = "TC" // TrustCoop prefix
  const orgPart = organizationId
    .substring(0, 4)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "0")
  const timestamp = Date.now().toString().slice(-6)
  const random = Math.floor(Math.random() * 10000)
    .toString()
    .padStart(4, "0")
  return `${prefix}${orgPart}${timestamp}${random}`.substring(0, 10)
}
\`\`\`

## Paystack Integration (Optional)

For cooperatives that want real bank-linked virtual accounts (DVA), TrustCoop also supports **Paystack Dedicated Virtual Accounts**:

- These are actual bank accounts (e.g., Wema Bank)
- Members can receive transfers from any Nigerian bank
- Requires Paystack Business verification
- Generated via `/api/member/virtual-account` endpoint

### When to Use Each:

| Feature | TrustCoop Account | Paystack DVA |
|---------|-------------------|--------------|
| Auto-generated | Yes (at registration) | No (manual trigger) |
| Receive bank transfers | No | Yes |
| Internal transactions | Yes | Yes |
| Requires Paystack | No | Yes |

## Transaction Tracking

All fund movements are recorded in the `transactions` table:

### Transaction Types:
- `deposit` - Member deposits funds
- `withdrawal` - Member withdraws funds
- `loan_credit` - Loan disbursement to member
- `loan_repayment` - Member repays loan
- `transfer` - Internal transfers

### Transaction Fields:
- `amount` - Transaction amount
- `balance_before` - Balance before transaction
- `balance_after` - Balance after transaction
- `description` - Human-readable description
- `status` - completed, pending, failed

## Viewing Transactions

Members can view all their transactions on the **Wallet** page, which displays:

1. Account number and details
2. Current balance
3. Total deposits and withdrawals
4. Complete transaction history with:
   - Transaction type
   - Amount (credit/debit)
   - Description
   - Date/time
   - Status
   - Balance after transaction

## Troubleshooting

### "Member account not found" Error

This error occurs when the session is stale. Solutions:
1. Log out completely
2. Clear browser cookies
3. Log in again

### Account Number Not Showing

If a member's account number is missing:
1. Check `members.virtual_account_number` in the database
2. The registration may have failed - check error logs
3. Admin can manually assign via member management

### Transactions Not Appearing

Ensure that:
1. The transaction was completed (status = "completed")
2. The `member_id` field is correctly set
3. The wallet page is refreshed after transactions
