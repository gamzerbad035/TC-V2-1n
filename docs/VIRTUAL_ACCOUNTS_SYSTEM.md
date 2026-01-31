# Virtual Account Numbers System - Complete Guide

## Overview

The Virtual Account Numbers system allows cooperative members to receive a **real, functional virtual account number** powered by Paystack's Dedicated Virtual Accounts (DVA) API. Members can transfer money to this account from any bank, and the funds are automatically credited to their wallet.

---

## How It Works

### 1. **Cooperative Setup** (Administrator)

Before members can generate virtual accounts, the cooperative administrator must configure Paystack API credentials:

1. Log in to the cooperative dashboard
2. Navigate to **Settings → Paystack Integration**
3. Enter the following credentials:
   - **Public Key**: Starts with `pk_test_` or `pk_live_`
   - **Secret Key**: Starts with `sk_test_` or `sk_live_`
4. Toggle **"Enable Paystack Integration"**
5. Save settings

**Where to get Paystack credentials:**
- Go to [https://dashboard.paystack.com/](https://dashboard.paystack.com/)
- Navigate to Settings → API Keys & Webhooks
- Copy your public and secret keys

---

### 2. **Member Virtual Account Generation**

Once Paystack is configured, members can generate their virtual account:

1. Log in to member portal
2. Go to **Wallet** page
3. Click **"Generate Virtual Account Number"**
4. Wait 5-10 seconds for Paystack API to create the account
5. Account details will be displayed:
   - **Bank Name**: Wema Bank (Paystack's partner bank)
   - **Account Number**: 10-digit unique account number
   - **Account Name**: Member's full name

---

### 3. **Making Deposits**

Members can deposit funds using their virtual account:

1. **From any bank app or USSD:**
   - Transfer to the generated account number
   - Use Wema Bank as the destination bank
   - Amount will be automatically credited within seconds

2. **Automatic Processing:**
   - Paystack sends webhook notification
   - System verifies the transaction
   - Member wallet is credited
   - Transaction is recorded
   - Member receives notification

---

## Technical Implementation

### Database Schema

**Members Table** - Stores virtual account details:
\`\`\`sql
-- Paystack DVA columns
paystack_customer_code TEXT      -- Paystack customer ID
paystack_account_number TEXT     -- Real virtual account number
paystack_bank_name TEXT          -- Bank name (Wema Bank)
paystack_account_name TEXT       -- Account name

-- Legacy columns (for backward compatibility)
virtual_account_number TEXT
virtual_account_bank TEXT
virtual_account_name TEXT
\`\`\`

**Paystack Settings Table** - Stores API credentials:
\`\`\`sql
CREATE TABLE paystack_settings (
  id UUID PRIMARY KEY,
  organization_id UUID NOT NULL,
  public_key TEXT NOT NULL,
  secret_key TEXT NOT NULL,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ
);
\`\`\`

---

### API Endpoints

#### 1. Generate Virtual Account
**POST** `/api/member/wallet/generate-account`

**Authentication:** Required (member session)

**Response:**
\`\`\`json
{
  "success": true,
  "accountNumber": "1234567890",
  "bankName": "Wema Bank",
  "accountName": "John Doe",
  "customerCode": "CUS_xxxxx",
  "message": "Real Paystack virtual account created successfully!",
  "isPaystackAccount": true
}
\`\`\`

**Error Responses:**

\`\`\`json
// Paystack not configured
{
  "error": "Paystack Integration Required",
  "message": "Your cooperative administrator needs to configure Paystack...",
  "requiresSetup": true
}

// Customer creation failed
{
  "error": "Failed to create Paystack customer",
  "message": "Unable to create customer account with Paystack"
}

// DVA creation failed
{
  "error": "Failed to create virtual account",
  "message": "Unable to create virtual account with Paystack..."
}
\`\`\`

#### 2. Paystack Webhook Handler
**POST** `/api/webhooks/paystack`

**Headers Required:**
- `x-paystack-signature`: HMAC SHA512 signature

**Events Handled:**

1. **`charge.success`** - Processes deposits
   - Verifies member by account number or customer code
   - Updates member wallet balance
   - Records transaction
   - Sends notification

2. **`dedicatedaccount.assign.success`** - Updates DVA details
   - Updates member record with final account details

---

### Paystack API Integration

#### Step 1: Create Customer
\`\`\`typescript
POST https://api.paystack.co/customer
Headers: {
  Authorization: Bearer sk_xxx,
  Content-Type: application/json
}
Body: {
  email: "member@example.com",
  first_name: "John",
  last_name: "Doe",
  phone: "+2348012345678"
}

Response: {
  data: {
    customer_code: "CUS_xxxxx"
  }
}
\`\`\`

#### Step 2: Create Dedicated Virtual Account
\`\`\`typescript
POST https://api.paystack.co/dedicated_account
Headers: {
  Authorization: Bearer sk_xxx,
  Content-Type: application/json
}
Body: {
  customer: "CUS_xxxxx",
  preferred_bank: "wema-bank"
}

Response: {
  data: {
    account_number: "1234567890",
    account_name: "John Doe",
    bank: {
      name: "Wema Bank",
      slug: "wema-bank"
    }
  }
}
\`\`\`

---

## Webhook Configuration

To receive automatic deposit notifications, configure the webhook URL in Paystack dashboard:

1. Go to [Paystack Dashboard](https://dashboard.paystack.com/)
2. Navigate to Settings → Webhooks
3. Add webhook URL: `https://your-domain.com/api/webhooks/paystack`
4. Select events to receive:
   - ✅ `charge.success`
   - ✅ `dedicatedaccount.assign.success`

**Webhook Signature Verification:**
\`\`\`typescript
const hash = crypto
  .createHmac('sha512', paystackSecretKey)
  .update(requestBody)
  .digest('hex');

if (hash !== signature) {
  return { error: 'Invalid signature' };
}
\`\`\`

---

## Testing

### Test Mode
For testing, use Paystack test keys (`pk_test_` and `sk_test_`):

1. Generate virtual account in test mode
2. Test deposits using Paystack's test bank accounts
3. Verify webhook events in Paystack dashboard logs

### Live Mode
For production, switch to live keys (`pk_live_` and `sk_live_`):

1. Ensure business is verified with Paystack
2. Update API keys in settings
3. Real bank transfers will credit wallets

---

## Security Considerations

### 1. **API Key Storage**
- Secret keys are stored in the database
- **Never** expose secret keys to frontend
- Use server-side API routes only

### 2. **Webhook Verification**
- Always verify webhook signatures
- Reject unsigned or invalid requests
- Log suspicious webhook attempts

### 3. **Member Verification**
- Match virtual account to member before crediting
- Verify transaction hasn't been processed before
- Log all deposit transactions with references

### 4. **Error Handling**
- Graceful fallback if Paystack is unavailable
- Clear error messages for members
- Admin notifications for failed deposits

---

## Troubleshooting

### Issue: "Paystack Integration Required"
**Solution:** Administrator needs to add Paystack API keys in Settings

### Issue: "Failed to create Paystack customer"
**Possible Causes:**
- Invalid API secret key
- Email already exists (check existing customer)
- Network connectivity issues

**Solution:** 
- Verify API keys are correct
- Check Paystack dashboard for existing customer
- Retry generation

### Issue: "Failed to create virtual account"
**Possible Causes:**
- Daily DVA limit reached (Paystack has limits)
- Customer not eligible for DVA
- Paystack service disruption

**Solution:**
- Wait and retry later
- Contact Paystack support
- Check Paystack service status

### Issue: Deposit not credited
**Debugging Steps:**
1. Check webhook logs in Paystack dashboard
2. Verify webhook URL is correctly configured
3. Check webhook signature verification
4. Verify member's virtual account number matches
5. Check transactions table for duplicate references

---

## API Flow Diagram

\`\`\`
Member Action: "Generate Virtual Account"
    ↓
Check if Paystack configured
    ↓
    ├─ NO → Show "Setup Required" message
    │
    └─ YES → Continue
           ↓
       Create Paystack Customer
           ↓
       Create Dedicated Virtual Account
           ↓
       Save account details to database
           ↓
       Display account number to member
           ↓
       Member makes bank transfer
           ↓
       Paystack sends webhook (charge.success)
           ↓
       Verify webhook signature
           ↓
       Find member by account number
           ↓
       Update wallet balance
           ↓
       Record transaction
           ↓
       Send notification to member
\`\`\`

---

## Support & Resources

- **Paystack Documentation**: https://paystack.com/docs/api
- **Paystack DVA Guide**: https://paystack.com/docs/payments/dedicated-virtual-accounts
- **Support**: support@paystack.com

---

## Future Enhancements

1. **Multiple Bank Options**: Allow choosing between Wema Bank and Titan Paystack
2. **Account Limits**: Set minimum/maximum deposit amounts
3. **Auto-split**: Automatically split deposits into savings and wallet
4. **Virtual Account History**: Show all transfers to the virtual account
5. **Bulk Generation**: Generate accounts for all members at once

---

*Last Updated: 2024*
