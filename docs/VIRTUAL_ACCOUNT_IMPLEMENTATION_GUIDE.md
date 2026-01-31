# Virtual Account Numbers Implementation Guide

## Overview

This system allows cooperative members to generate real, functional virtual account numbers through Paystack's Dedicated Virtual Account (DVA) API. Members can receive funds directly to their unique 10-digit account numbers, which automatically credit their cooperative wallet.

## System Architecture

\`\`\`
┌─────────────────────────────────────────────────────────────┐
│                    Cooperative Admin                         │
│              (Configure Paystack Credentials)                │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ├─> Settings → Payment Tab
                     ├─> Enter Public & Secret Keys
                     └─> Enable Paystack
                     
┌─────────────────────────────────────────────────────────────┐
│                    Member Dashboard                          │
│              (Generate Virtual Account)                      │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ├─> Wallet Page
                     ├─> Click "Generate Account Number"
                     └─> Instant account creation
                     
┌─────────────────────────────────────────────────────────────┐
│                    Paystack API                              │
│              (DVA Creation & Webhooks)                       │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ├─> Create Customer
                     ├─> Assign Dedicated Virtual Account
                     └─> Handle Deposit Webhooks
                     
┌─────────────────────────────────────────────────────────────┐
│                    Auto Credit System                        │
│              (Webhook → Wallet Update)                       │
└─────────────────────────────────────────────────────────────┘
\`\`\`

## Implementation Steps

### Step 1: Cooperative Paystack Setup

#### 1.1 Create Paystack Account
1. Go to https://paystack.com
2. Sign up or log in to your business account
3. Complete KYC verification (required for live mode)
4. Navigate to Settings → API Keys & Webhooks

#### 1.2 Get API Credentials
\`\`\`
Public Key: pk_live_xxxxxxxxxxxxxxxxxxxxxxxx
Secret Key: sk_live_xxxxxxxxxxxxxxxxxxxxxxxx
Webhook Secret: whsec_xxxxxxxxxxxxxxxxxxxxxxxx (optional but recommended)
\`\`\`

#### 1.3 Configure in TrustCoop
1. Log in to Cooperative Dashboard
2. Navigate to **Settings → Payment Tab**
3. Enter your Paystack credentials:
   - **Public Key**: Used for client-side integrations
   - **Secret Key**: Used for server-side API calls (encrypted)
   - **Webhook Secret**: For verifying webhook signatures
4. Toggle "Enable Paystack Payments"
5. Click **Save Paystack Settings**

**Security Notes:**
- Secret keys are encrypted in the database
- Never expose secret keys in client-side code
- Webhook signature verification prevents fraudulent requests

### Step 2: Member Account Generation

#### 2.1 Member Access
1. Member logs into their portal
2. Navigates to **Wallet** page
3. If no account exists, sees "Generate Account Number" section

#### 2.2 Generation Process
\`\`\`
Member clicks "Generate 10-Digit Account Number"
    ↓
API verifies member authentication
    ↓
Check if Paystack is configured
    ↓
YES: Create Paystack DVA        NO: Generate local 10-digit number
    ↓                                ↓
Create customer on Paystack         Use timestamp + member ID hash
    ↓                                ↓
Assign dedicated virtual account    Save to database
    ↓                                ↓
Save account details to database    Display to member
    ↓
Display account number to member
\`\`\`

#### 2.3 Account Details Displayed
- **Account Number**: 10-digit unique number
- **Bank Name**: Wema Bank (Paystack) or TrustCoop Internal (local)
- **Account Name**: Member's full name
- **Account Type**: Virtual Account badge

### Step 3: Deposit Flow

#### 3.1 Member Initiates Deposit
Member has 2 options:

**Option A: Bank Transfer to Virtual Account**
\`\`\`
1. Member receives account number
2. Member uses any bank to transfer funds
3. Paystack receives the transfer
4. Paystack sends webhook to TrustCoop
5. TrustCoop credits member wallet automatically
6. Member receives notification
\`\`\`

**Option B: Direct Card Payment**
\`\`\`
1. Member clicks "Fund Wallet" button
2. Enters amount (minimum ₦100)
3. Clicks "Pay with Paystack"
4. Completes payment on Paystack modal
5. Payment verified
6. Wallet credited instantly
7. Member sees updated balance
\`\`\`

#### 3.2 Webhook Processing
\`\`\`javascript
// Paystack sends webhook to: /api/webhooks/paystack

Event: charge.success
{
  event: "charge.success",
  data: {
    reference: "TRX123456",
    amount: 50000, // in kobo (₦500)
    channel: "dedicated_nuban", // or "card"
    dedicated_account: {
      account_number: "1234567890"
    },
    customer: {
      email: "member@example.com"
    }
  }
}

Processing Steps:
1. Verify webhook signature
2. Find member by virtual account number
3. Calculate new balance
4. Update member wallet
5. Record transaction
6. Send notification to member
\`\`\`

### Step 4: Verification & Testing

#### 4.1 Test Mode Setup
\`\`\`bash
# Use test keys for development
Public Key: pk_test_xxxxxxxxxxxxxxxxxxxxxxxx
Secret Key: sk_test_xxxxxxxxxxxxxxxxxxxxxxxx
\`\`\`

#### 4.2 Test Account Generation
1. Configure test keys in Settings
2. Generate virtual account for a test member
3. Expected result: 
   - Account number created
   - Stored in database
   - Displayed on wallet page

#### 4.3 Test Deposit (Paystack Test Cards)
\`\`\`
Card Number: 4084084084084081 (Visa)
Expiry: Any future date
CVV: Any 3 digits
\`\`\`

#### 4.4 Webhook Testing
1. Use Paystack's webhook tester in dashboard
2. Or use ngrok for local testing:
   \`\`\`bash
   ngrok http 3000
   \`\`\`
3. Set webhook URL in Paystack:
   \`\`\`
   https://your-domain.com/api/webhooks/paystack
   \`\`\`

### Step 5: Go Live

#### 5.1 Switch to Live Keys
1. Complete Paystack KYC verification
2. Get live API keys
3. Update in TrustCoop Settings
4. Test with small real transaction

#### 5.2 Production Checklist
- [ ] Live Paystack keys configured
- [ ] Webhook URL set in Paystack dashboard
- [ ] Webhook signature verification enabled
- [ ] SSL certificate active (HTTPS)
- [ ] Test transaction successful
- [ ] Member notifications working
- [ ] Transaction history recording correctly

## API Reference

### Generate Virtual Account
\`\`\`http
POST /api/member/wallet/generate-account
Authorization: Bearer {user_token}

Response:
{
  "success": true,
  "accountNumber": "1234567890",
  "bankName": "Wema Bank",
  "accountName": "John Doe",
  "message": "Paystack virtual account created successfully"
}
\`\`\`

### Get Paystack Settings
\`\`\`http
GET /api/cooperative/settings/paystack?organizationId={id}

Response:
{
  "publicKey": "pk_live_xxxxx",
  "isGlobal": false
}
\`\`\`

### Save Paystack Settings
\`\`\`http
POST /api/cooperative/settings/paystack
Content-Type: application/json

{
  "organizationId": "uuid",
  "publicKey": "pk_live_xxxxx",
  "secretKey": "sk_live_xxxxx",
  "webhookSecret": "whsec_xxxxx",
  "isEnabled": true
}
\`\`\`

### Paystack Webhook
\`\`\`http
POST /api/webhooks/paystack
X-Paystack-Signature: {signature}

{
  "event": "charge.success",
  "data": {
    "reference": "TRX123",
    "amount": 50000,
    "channel": "dedicated_nuban",
    "dedicated_account": {
      "account_number": "1234567890"
    }
  }
}
\`\`\`

## Database Schema

### paystack_settings Table
\`\`\`sql
CREATE TABLE paystack_settings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID REFERENCES organizations(id),
  public_key TEXT NOT NULL,
  secret_key TEXT NOT NULL, -- encrypted
  webhook_secret TEXT,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
\`\`\`

### members Table (Virtual Account Fields)
\`\`\`sql
ALTER TABLE members ADD COLUMN IF NOT EXISTS virtual_account_number VARCHAR(20);
ALTER TABLE members ADD COLUMN IF NOT EXISTS virtual_account_bank VARCHAR(100);
ALTER TABLE members ADD COLUMN IF NOT EXISTS virtual_account_name VARCHAR(200);
ALTER TABLE members ADD COLUMN IF NOT EXISTS paystack_customer_code VARCHAR(100);
ALTER TABLE members ADD COLUMN IF NOT EXISTS paystack_account_number VARCHAR(20);
ALTER TABLE members ADD COLUMN IF NOT EXISTS paystack_bank_name VARCHAR(100);
ALTER TABLE members ADD COLUMN IF NOT EXISTS paystack_dva_id VARCHAR(100);
\`\`\`

## Error Handling

### Common Errors & Solutions

#### Error: "Paystack not configured"
**Cause**: No API keys set in cooperative settings
**Solution**: Admin must configure Paystack keys in Settings → Payment

#### Error: "Failed to generate account number"
**Cause**: Paystack API error or invalid credentials
**Solution**: 
1. Verify API keys are correct
2. Check Paystack account status
3. Review server logs for specific error
4. System falls back to local account number

#### Error: "Account number already exists"
**Cause**: Member already has an account
**Solution**: Display existing account, no action needed

#### Error: "Webhook signature verification failed"
**Cause**: Invalid or missing webhook secret
**Solution**: Update webhook secret in settings

## Security Best Practices

### 1. API Key Protection
- Store secret keys encrypted in database
- Never log secret keys
- Use environment variables for fallback keys
- Rotate keys periodically

### 2. Webhook Security
\`\`\`javascript
// Always verify webhook signatures
const hash = crypto
  .createHmac("sha512", secretKey)
  .update(requestBody)
  .digest("hex");

if (hash !== signature) {
  return Response.json({ error: "Invalid signature" }, { status: 401 });
}
\`\`\`

### 3. Rate Limiting
\`\`\`javascript
// Limit account generation attempts
const MAX_ATTEMPTS = 3;
const COOLDOWN_PERIOD = 3600; // 1 hour
\`\`\`

### 4. Input Validation
\`\`\`javascript
// Validate all user inputs
if (!amount || amount < 100) {
  return Response.json({ error: "Minimum deposit is ₦100" }, { status: 400 });
}
\`\`\`

## Monitoring & Maintenance

### Key Metrics to Track
1. **Account Generation Success Rate**
   - Target: >95%
   - Alert if <90%

2. **Deposit Success Rate**
   - Target: >98%
   - Track failed webhook processing

3. **Average Deposit Time**
   - Bank transfer: <5 minutes
   - Card payment: Instant

4. **Webhook Response Time**
   - Target: <2 seconds
   - Alert if >5 seconds

### Logs to Monitor
\`\`\`javascript
console.log("[v0] DVA transfer - account number:", accountNumber)
console.log("[v0] Found member:", member.id, member.full_name)
console.log("[v0] Updating balance - current:", current, "new:", newBalance)
console.log("[v0] Deposit processed successfully")
\`\`\`

### Regular Maintenance
- Weekly: Review failed transactions
- Monthly: Audit account generation logs
- Quarterly: Review and rotate API keys
- Annually: Update Paystack integration to latest API version

## Troubleshooting Guide

### Member Can't Generate Account
1. Check if Paystack is configured (Settings → Payment)
2. Verify member is authenticated
3. Check if member already has account
4. Review server logs for errors
5. Test with admin account

### Deposits Not Crediting
1. Verify webhook URL is correct in Paystack
2. Check webhook signature verification
3. Review webhook logs in Paystack dashboard
4. Confirm member's virtual account number matches
5. Check database for transaction records

### Wrong Amount Credited
1. Check if amount conversion is correct (kobo to naira)
2. Verify transaction wasn't processed twice
3. Review webhook payload in logs
4. Check for duplicate webhook calls

## Support & Resources

### Paystack Resources
- Dashboard: https://dashboard.paystack.com
- Documentation: https://paystack.com/docs
- API Reference: https://paystack.com/docs/api
- Support: support@paystack.com

### TrustCoop Resources
- Technical Documentation: `/docs`
- API Endpoints: See above
- GitHub Issues: [repository URL]
- Support Email: [support email]

## Appendix

### A. Test Scenarios

#### Scenario 1: First-Time Account Generation
\`\`\`
Given: New member with no virtual account
When: Member clicks "Generate Account Number"
Then: 
  - Paystack customer created
  - DVA assigned
  - Account details saved
  - Account displayed to member
\`\`\`

#### Scenario 2: Bank Transfer Deposit
\`\`\`
Given: Member with virtual account
When: External bank transfer of ₦5,000
Then:
  - Paystack receives transfer
  - Webhook sent to TrustCoop
  - Member wallet credited ₦5,000
  - Transaction recorded
  - Notification sent
\`\`\`

#### Scenario 3: Fallback to Local Account
\`\`\`
Given: Paystack not configured
When: Member generates account
Then:
  - Local 10-digit number generated
  - Account saved as "TrustCoop Internal"
  - Account displayed to member
  - Note shown about limited functionality
\`\`\`

### B. Sample Code Snippets

#### Check if Member Has Account
\`\`\`typescript
const { data: member } = await supabase
  .from("members")
  .select("virtual_account_number, virtual_account_bank")
  .eq("id", memberId)
  .single();

if (member?.virtual_account_number) {
  // Account exists
  return {
    hasAccount: true,
    accountNumber: member.virtual_account_number,
    bankName: member.virtual_account_bank
  };
}
\`\`\`

#### Manually Credit Wallet (Admin)
\`\`\`typescript
// For manual reconciliation
const { error } = await supabase.rpc("credit_member_wallet", {
  p_member_id: memberId,
  p_amount: amount,
  p_description: "Manual credit - bank transfer",
  p_reference: "MANUAL123"
});
\`\`\`

---

## Quick Start Checklist

- [ ] Admin configured Paystack keys in Settings
- [ ] Member generated virtual account
- [ ] Test deposit successful
- [ ] Webhook processing working
- [ ] Notifications being sent
- [ ] Transaction history accurate
- [ ] Ready for production use

**Last Updated**: 2024
**Version**: 1.0.0
