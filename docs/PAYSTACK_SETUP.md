# Paystack Integration Setup Guide

## Overview
CoopEasy uses Paystack for secure payment processing for cooperative wallet funding.

## Setup Instructions

### 1. Get Your Paystack Keys
1. Log in to your Paystack Dashboard: https://dashboard.paystack.com
2. Go to Settings > API Keys & Webhooks
3. Copy your:
   - **Public Key** (starts with `pk_test_` or `pk_live_`)
   - **Secret Key** (starts with `sk_test_` or `sk_live_`)

### 2. Configure Paystack in CoopEasy
1. Log in as Cooperative Admin
2. Navigate to **Settings** > **Paystack**
3. Enter your Paystack keys:
   - Public Key: Your Paystack public key
   - Secret Key: Your Paystack secret key
4. Toggle "Enable Paystack" to activate
5. Click **Save Settings**

### 3. Configure Webhook (Important!)
To receive automatic payment notifications:

1. Go to Paystack Dashboard > Settings > API Keys & Webhooks
2. Click "Add Webhook"
3. Enter your webhook URL: `https://yourdomain.com/api/webhooks/paystack`
4. Select events to receive:
   - ✅ charge.success
5. Click "Add Webhook"

### 4. Environment Variables
Add to your `.env.local` or Vercel environment variables:

\`\`\`
PAYSTACK_SECRET_KEY=sk_live_your_secret_key_here
\`\`\`

**Note**: The webhook verification uses this secret key to validate incoming webhook calls.

## Testing

### Test Mode
- Use test keys (`pk_test_...` and `sk_test_...`) for testing
- Test cards: https://paystack.com/docs/payments/test-payments
- Test card: `4084 0840 8408 4081` (Successful transaction)
- CVV: Any 3 digits
- Expiry: Any future date
- PIN: `0000`
- OTP: `123456`

### Live Mode
- Use live keys (`pk_live_...` and `sk_live_...`) for production
- Real money transactions

## Features

### Cooperative Wallet Funding
1. Go to **Wallet** page
2. Click **Fund Cooperative Wallet**
3. Enter amount (minimum ₦100)
4. Click **Pay with Paystack**
5. Complete payment in Paystack popup
6. Funds are automatically credited to your cooperative wallet

### Transfer to Member Wallet
After funding the cooperative wallet, admins can:
1. Transfer funds to member wallets for loan disbursements
2. Track all transfers in transaction history

## Security Notes

- **Never commit secret keys to version control**
- Use environment variables for all keys
- Test thoroughly in test mode before going live
- Monitor webhook logs in Paystack dashboard
- Verify all transactions before crediting

## Callback URL vs Webhook URL

### Callback URL
- **Not needed for Paystack Popup integration**
- The popup handles the callback in the browser
- After successful payment, verification happens via API call

### Webhook URL (Required)
- **URL**: `https://yourdomain.com/api/webhooks/paystack`
- **Purpose**: Receives server-to-server notifications from Paystack
- **When**: After payment events (charge.success, etc.)
- **Important**: Ensures payment is recorded even if user closes browser

## Troubleshooting

### "Paystack is not configured" Error
- Check that Paystack settings are saved in Settings > Paystack
- Verify public key is entered correctly
- Ensure "Enable Paystack" is toggled on

### Payment Not Reflected
- Check webhook is configured correctly in Paystack dashboard
- Verify webhook URL is accessible (not localhost for live mode)
- Check server logs for webhook errors
- Manually verify payment in Paystack dashboard

### "Failed to initialize payment" Error
- Ensure Paystack script has loaded (check browser console)
- Verify public key is valid
- Check browser allows popups from your domain
- Try refreshing the page

## Support
For Paystack-specific issues, contact: support@paystack.com
For CoopEasy issues, contact your system administrator
