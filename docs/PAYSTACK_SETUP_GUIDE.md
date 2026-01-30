# Paystack Virtual Accounts - Administrator Setup Guide

## Quick Start Guide for Cooperative Administrators

This guide will walk you through setting up Paystack integration to enable real virtual account numbers for your members.

---

## Prerequisites

1. **Active Paystack Account**
   - Sign up at [https://paystack.com/signup](https://paystack.com/signup)
   - Verify your email address
   - Complete business verification (for live mode)

2. **Cooperative Administrator Access**
   - Must be logged in to cooperative dashboard
   - Must have admin privileges

---

## Step-by-Step Setup

### Step 1: Get Your Paystack API Keys

1. **Log in to Paystack Dashboard**
   - Go to [https://dashboard.paystack.com/](https://dashboard.paystack.com/)
   - Sign in with your Paystack credentials

2. **Navigate to API Keys**
   - Click on **Settings** in the left sidebar
   - Select **API Keys & Webhooks**

3. **Copy Your API Keys**
   
   **For Testing (Recommended to start):**
   - Copy **Test Public Key** (starts with `pk_test_`)
   - Copy **Test Secret Key** (starts with `sk_test_`)
   - Click "Show" next to secret key to reveal it
   
   **For Production (After testing):**
   - Copy **Live Public Key** (starts with `pk_live_`)
   - Copy **Live Secret Key** (starts with `sk_live_`)
   - ⚠️ Keep secret keys confidential!

---

### Step 2: Configure Paystack in Your Cooperative

1. **Log in to Cooperative Dashboard**
   - Navigate to your admin dashboard
   - URL: `https://your-domain.com/auth/cooperative`

2. **Go to Settings**
   - Click **Settings** in the left navigation menu
   - Select **Paystack Integration** or **Payment Settings**

3. **Enter API Credentials**
   - **Public Key**: Paste your Paystack public key
   - **Secret Key**: Paste your Paystack secret key
   - Toggle **"Enable Paystack Integration"** to ON
   - Click **Save Settings**

4. **Verify Configuration**
   - You should see a success message
   - Status should show "Active" or "Enabled"

---

### Step 3: Configure Paystack Webhooks

Webhooks allow Paystack to notify your system when deposits are received.

1. **Go Back to Paystack Dashboard**
   - Navigate to **Settings → Webhooks**

2. **Add Webhook URL**
   - Click **"Add Webhook URL"**
   - Enter: `https://your-domain.com/api/webhooks/paystack`
   - Replace `your-domain.com` with your actual domain

3. **Select Events**
   - Check these events:
     - ✅ **charge.success** (for deposits)
     - ✅ **dedicatedaccount.assign.success** (for account creation)
   - Leave other events unchecked

4. **Save Webhook**
   - Click **Save**
   - Webhook should show as "Active"

---

### Step 4: Test the Integration

1. **Ask a Test Member to Generate Account**
   - Have a member log in
   - Navigate to **Wallet** page
   - Click **"Generate Virtual Account Number"**
   - Wait 5-10 seconds

2. **Verify Account Creation**
   - Member should see:
     - Account Number (10 digits)
     - Bank Name (Wema Bank)
     - Account Name (Member's name)
   - Status should show "Real Paystack virtual account created"

3. **Test a Deposit** (Test Mode Only)
   - Use Paystack's test accounts to simulate deposits
   - Check if wallet balance updates
   - Verify transaction is recorded

---

## Test vs Live Mode

### Test Mode (Development)
- **Keys**: Use `pk_test_` and `sk_test_`
- **Purpose**: Testing without real money
- **Deposits**: Use Paystack test accounts
- **Webhook**: Test webhook events
- **Benefits**: Safe to experiment

### Live Mode (Production)
- **Keys**: Use `pk_live_` and `sk_live_`
- **Purpose**: Real transactions
- **Deposits**: Real bank transfers
- **Requirement**: Business must be verified
- **Benefits**: Actual money transfers

⚠️ **Switch to Live Mode only after thorough testing!**

---

## Troubleshooting

### Issue: "Invalid API Keys"
**Solution:**
- Verify you copied the keys correctly (no extra spaces)
- Ensure you're using matching test keys or live keys (don't mix)
- Check if keys are from the correct Paystack account

### Issue: Members See "Paystack Integration Required"
**Solution:**
- Verify Paystack settings are saved in your dashboard
- Ensure "Enable Paystack Integration" toggle is ON
- Check organization_id matches in database

### Issue: Virtual Account Generation Fails
**Solution:**
- Check internet connectivity
- Verify API secret key is correct
- Check Paystack dashboard for error logs
- Contact Paystack support if issue persists

### Issue: Deposits Not Credited
**Solution:**
1. **Check Webhook Configuration:**
   - Verify webhook URL is correct
   - Ensure webhook is "Active" in Paystack
   - Check webhook secret matches

2. **Check Webhook Logs:**
   - Go to Paystack Dashboard → Settings → Webhooks
   - Click on your webhook
   - View recent events and responses

3. **Check Application Logs:**
   - Look for webhook processing errors
   - Verify member account number matches deposit

### Issue: "Business Verification Required"
**For Live Mode Only:**
- Complete Paystack business verification
- Upload required documents
- Wait for approval (usually 1-3 business days)

---

## Security Best Practices

### 1. **Protect Secret Keys**
- ❌ Never share secret keys publicly
- ❌ Don't commit keys to Git repositories
- ❌ Don't send keys via email or chat
- ✅ Store securely in your admin dashboard only

### 2. **Use Test Mode First**
- Always test with test keys before going live
- Verify all features work correctly
- Test webhook notifications

### 3. **Monitor Transactions**
- Regularly check transaction logs
- Verify deposits match expected amounts
- Report suspicious activities

### 4. **Keep Keys Updated**
- Rotate keys periodically
- Update immediately if compromised
- Use different keys for test and live environments

---

## Support Resources

### Paystack Support
- **Email**: support@paystack.com
- **Phone**: +234 (0) 908 531 1111
- **Documentation**: https://paystack.com/docs
- **Status**: https://status.paystack.com

### Application Support
- Check documentation in `/docs` folder
- Review error logs in admin dashboard
- Contact technical support team

---

## Quick Reference

| Item | Value |
|------|-------|
| Paystack Dashboard | https://dashboard.paystack.com |
| API Documentation | https://paystack.com/docs/api |
| Webhook URL Format | `https://your-domain/api/webhooks/paystack` |
| Test Public Key | Starts with `pk_test_` |
| Test Secret Key | Starts with `sk_test_` |
| Live Public Key | Starts with `pk_live_` |
| Live Secret Key | Starts with `sk_live_` |
| DVA Bank | Wema Bank or Titan Paystack |

---

## Next Steps

After successful setup:

1. ✅ Notify all members about virtual account feature
2. ✅ Create user guide for members
3. ✅ Monitor first few transactions closely
4. ✅ Collect feedback from members
5. ✅ Consider switching to live mode when ready

---

*For technical implementation details, see [VIRTUAL_ACCOUNTS_SYSTEM.md](/docs/VIRTUAL_ACCOUNTS_SYSTEM.md)*
