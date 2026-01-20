# Paystack Webhook & Callback URL Configuration Guide

This guide explains how to configure Paystack Webhook URL and Callback URL for TrustCoop to enable seamless transaction notifications and updates.

## Understanding Callback URL vs Webhook URL

### Callback URL
- **Purpose**: Redirects users back to your application after completing payment
- **When triggered**: Immediately after successful payment (browser redirect)
- **Use case**: Updating the UI, showing success message
- **Required for**: Card payments, inline popup

### Webhook URL
- **Purpose**: Server-to-server notification of payment events
- **When triggered**: For all payment events (success, failed, refund, etc.)
- **Use case**: Updating database, sending notifications, reconciliation
- **Required for**: Bank transfers (DVA), recurring payments, refunds

## Step 1: Access Paystack Dashboard

1. Go to [Paystack Dashboard](https://dashboard.paystack.com)
2. Login with your credentials
3. Navigate to **Settings** in the sidebar

## Step 2: Configure Webhook URL

1. In Settings, click on **API Keys & Webhooks**
2. Scroll to the **Webhook URL** section
3. Enter your webhook URL:
   \`\`\`
   https://trustcoopapp.com/api/webhooks/paystack
   \`\`\`
4. Click **Save**

### Webhook Events Handled
TrustCoop handles these webhook events:
- `charge.success` - Payment completed (card or bank transfer)
- `dedicatedaccount.assign.success` - Virtual account created
- `transfer.success` - Payout completed
- `transfer.failed` - Payout failed

## Step 3: Configure Callback URL (Optional)

The callback URL is set dynamically in code, but you can set a default:

1. In Settings, click on **API Keys & Webhooks**
2. Scroll to **Callback URL**
3. Enter your default callback:
   \`\`\`
   https://trustcoopapp.com/api/webhooks/paystack/callback
   \`\`\`

**Note**: TrustCoop uses inline popup which handles callbacks automatically.

## Step 4: Get Your API Keys

1. In **Settings** → **API Keys & Webhooks**
2. Copy your keys:
   - **Public Key**: `pk_test_xxx` (for frontend)
   - **Secret Key**: `sk_test_xxx` (for backend)

### For Production
1. Toggle **Live Mode** in the dashboard
2. Copy the live keys:
   - **Public Key**: `pk_live_xxx`
   - **Secret Key**: `sk_live_xxx`

## Step 5: Add Keys to TrustCoop

### Option A: Via Super Admin Dashboard
1. Login to TrustCoop as Super Admin
2. Go to **Settings** → **Payment Configuration**
3. Enter your Paystack keys
4. Click **Save**

### Option B: Via Environment Variables
Add to your environment:
\`\`\`env
PAYSTACK_SECRET_KEY=sk_live_xxxxxxxxxxxxx
NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY=pk_live_xxxxxxxxxxxxx
\`\`\`

## Step 6: Verify Webhook Configuration

### Test Webhook Endpoint
\`\`\`bash
curl -X POST https://trustcoopapp.com/api/webhooks/paystack \
  -H "Content-Type: application/json" \
  -H "x-paystack-signature: test" \
  -d '{"event": "test"}'
\`\`\`

### Check Webhook Logs
1. In Paystack Dashboard, go to **Logs** → **Webhooks**
2. View recent webhook deliveries
3. Check for successful (200) responses

## Troubleshooting

### "Attribute callback must be a valid function" Error
**Cause**: The callback function is undefined when Paystack popup opens.

**Solution**: Ensure callback functions are defined before calling `PaystackPop.setup()`:
\`\`\`javascript
const handler = window.PaystackPop.setup({
  key: publicKey,
  email: email,
  amount: amount * 100,
  callback: function(response) {  // Use function declaration
    // Handle success
  },
  onClose: function() {  // Use function declaration
    // Handle close
  }
});
\`\`\`

### Webhook Not Receiving Events
1. Verify webhook URL is correct and accessible
2. Check your server logs for incoming requests
3. Ensure SSL certificate is valid (HTTPS required)
4. Verify signature validation is working

### Payment Not Updating Balance
1. Check webhook logs in Paystack dashboard
2. Verify member exists with correct customer_code
3. Check server logs for error messages
4. Ensure database connection is working

### Virtual Account Not Creating
1. Verify DVA is enabled on your Paystack account
2. Check webhook for `dedicatedaccount.assign.success`
3. Ensure member has valid email and phone

## Webhook Signature Verification

TrustCoop automatically verifies webhook signatures:

\`\`\`javascript
const crypto = require('crypto');
const hash = crypto
  .createHmac('sha512', secretKey)
  .update(requestBody)
  .digest('hex');

if (hash !== signature) {
  // Invalid webhook - reject
}
\`\`\`

## Testing in Development

### Use Paystack Test Mode
1. Use test keys (`pk_test_xxx`, `sk_test_xxx`)
2. Use test card: `4084084084084081`
3. Expiry: Any future date
4. CVV: `408`
5. OTP: `123456`

### Test Bank Transfer
1. Create a virtual account
2. Use Paystack test transfer to simulate deposit
3. Check webhook delivery

## Production Checklist

- [ ] Switch to live API keys
- [ ] Update webhook URL to production domain
- [ ] Verify SSL certificate
- [ ] Test with real payment (small amount)
- [ ] Enable webhook notifications in Paystack
- [ ] Set up webhook failure alerts
- [ ] Document API keys securely

## Support

For issues:
1. Check Paystack documentation: https://paystack.com/docs
2. Contact Paystack support: support@paystack.com
3. Contact TrustCoop support: support@trustcoopapp.com
