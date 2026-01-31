# Virtual Accounts Testing Checklist

This document provides a comprehensive testing checklist to verify that the Paystack virtual account system is working correctly.

---

## Prerequisites

Before testing, ensure:
- [ ] Paystack business account is verified and live
- [ ] Cooperative has configured Paystack API keys in Settings
- [ ] Test bank account is ready for transfers
- [ ] Webhook URL is configured in Paystack dashboard

---

## 1. Administrator Setup Tests

### 1.1 Paystack API Configuration
**Location:** `/auth/cooperative/settings/paystack`

- [ ] Navigate to Paystack settings page
- [ ] Verify form displays correctly with Public Key and Secret Key fields
- [ ] Enter test API keys from Paystack
- [ ] Click "Save Settings"
- [ ] Verify success message appears
- [ ] Refresh page and confirm keys are saved (masked)
- [ ] Test with invalid keys - should show error
- [ ] Test "Test Connection" button if available

**Expected Results:**
- ✅ Settings saved successfully
- ✅ Keys encrypted in database
- ✅ Status shows "Active"

### 1.2 Webhook Configuration
**Location:** Paystack Dashboard > Settings > Webhooks

- [ ] Copy webhook URL: `https://your-domain.com/api/webhooks/paystack`
- [ ] Add webhook in Paystack dashboard
- [ ] Select events: `charge.success`, `transfer.success`
- [ ] Save webhook configuration
- [ ] Test webhook from Paystack dashboard

**Expected Results:**
- ✅ Webhook receives test event
- ✅ Returns 200 OK response

---

## 2. Member Virtual Account Generation Tests

### 2.1 Generate Virtual Account
**Location:** `/member/wallet`

#### Test Case 1: First-Time Generation
- [ ] Login as a new member
- [ ] Navigate to Wallet page
- [ ] Verify "Generate Virtual Account Number" button appears
- [ ] Click generate button
- [ ] Wait for Paystack API response (5-10 seconds)
- [ ] Verify success message appears
- [ ] Verify account details displayed:
  - 10-digit account number
  - Bank name (Wema Bank or Titan Bank)
  - Account name (member's full name)
  - Green badge "Real Paystack Account"

**Expected Results:**
- ✅ Account number generated successfully
- ✅ Account details saved to database
- ✅ Badge shows "Real Paystack Account"
- ✅ Copy button works correctly

**Check Database:**
\`\`\`sql
SELECT 
  full_name,
  email,
  paystack_customer_code,
  paystack_account_number,
  paystack_bank_name,
  paystack_account_name
FROM members
WHERE email = 'member@example.com';
\`\`\`

#### Test Case 2: Already Has Account
- [ ] Member with existing virtual account
- [ ] Navigate to Wallet page
- [ ] Verify account details displayed
- [ ] Verify no "Generate" button shown
- [ ] Account number should be visible and copyable

**Expected Results:**
- ✅ Existing account displayed
- ✅ All details correct
- ✅ Copy functionality works

#### Test Case 3: Paystack Not Configured
- [ ] Login as member in org without Paystack setup
- [ ] Navigate to Wallet page
- [ ] Click "Generate Virtual Account Number"
- [ ] Verify error message: "Paystack Integration Required"
- [ ] Message should instruct to contact administrator

**Expected Results:**
- ✅ Clear error message displayed
- ✅ No fake account number generated
- ✅ User understands next steps

---

## 3. Deposit Tests (Real Money)

### 3.1 Bank Transfer Deposit
**This test uses real money - use small amounts (₦100-500)**

#### Setup:
- [ ] Member has generated virtual account
- [ ] Note current wallet balance
- [ ] Note virtual account number
- [ ] Have bank app ready for transfer

#### Test Process:
1. **Initiate Transfer**
   - [ ] Open your bank app
   - [ ] Select "Transfer" or "Send Money"
   - [ ] Enter virtual account number
   - [ ] Bank should show account name (verify it matches)
   - [ ] Enter amount (test with ₦100)
   - [ ] Add narration: "Test deposit"
   - [ ] Complete transfer

2. **Wait for Webhook**
   - [ ] Transfer should complete within 30 seconds
   - [ ] Paystack receives transfer notification
   - [ ] Webhook processes the deposit
   - [ ] Wait 1-2 minutes maximum

3. **Verify Credit**
   - [ ] Refresh wallet page
   - [ ] Check wallet balance increased by ₦100
   - [ ] Check transaction history
   - [ ] Verify transaction shows:
     - Type: Deposit
     - Amount: ₦100 (credit)
     - Status: Completed
     - Description mentions transfer
     - Timestamp is recent
     - Balance after is correct

**Expected Results:**
- ✅ Transfer completes successfully in bank app
- ✅ Account name matches member name
- ✅ Wallet credited within 2 minutes
- ✅ Transaction recorded correctly
- ✅ Balance accurate

**Check Database:**
\`\`\`sql
-- Check wallet balance
SELECT balance, total_deposits, updated_at 
FROM member_wallets 
WHERE member_id = 'member-uuid';

-- Check transaction record
SELECT * FROM transactions 
WHERE member_id = 'member-uuid' 
ORDER BY created_at DESC 
LIMIT 1;
\`\`\`

#### Test Case: Large Deposit
- [ ] Repeat with ₦5,000
- [ ] Verify all steps work the same
- [ ] No amount limitations (unless set by Paystack)

#### Test Case: Multiple Deposits
- [ ] Make 3 transfers in quick succession
- [ ] Verify all 3 are credited
- [ ] Verify all 3 appear in history
- [ ] Verify final balance is correct

**Expected Results:**
- ✅ All deposits processed
- ✅ No duplicates
- ✅ Correct final balance

---

## 4. Error Handling Tests

### 4.1 Network Errors
- [ ] Simulate network interruption during generation
- [ ] Verify appropriate error message
- [ ] Retry should work

### 4.2 Duplicate Prevention
- [ ] Try generating account twice quickly
- [ ] Should prevent duplicate or return existing

### 4.3 Invalid API Keys
- [ ] Admin enters wrong Paystack keys
- [ ] Member tries to generate account
- [ ] Verify clear error message

---

## 5. Webhook Tests

### 5.1 Webhook Security
- [ ] Test webhook without signature - should fail
- [ ] Test webhook with wrong signature - should fail
- [ ] Test webhook with correct signature - should succeed

### 5.2 Duplicate Webhook Prevention
- [ ] Send same webhook twice
- [ ] Verify only one credit
- [ ] Check idempotency

### 5.3 Failed Transfer Handling
- [ ] Simulate failed Paystack transfer
- [ ] Webhook should not credit wallet
- [ ] Should log error appropriately

---

## 6. UI/UX Tests

### 6.1 Responsive Design
- [ ] Test on mobile phone (iOS)
- [ ] Test on mobile phone (Android)
- [ ] Test on tablet
- [ ] Test on desktop
- [ ] Verify account number readable on all screens
- [ ] Verify copy button works on touch devices

### 6.2 Copy Functionality
- [ ] Click copy button
- [ ] Verify toast notification
- [ ] Paste in another app
- [ ] Verify correct number copied

### 6.3 Loading States
- [ ] Verify spinner shows during generation
- [ ] Verify appropriate message
- [ ] No frozen UI

---

## 7. Integration Tests

### 7.1 Savings Integration
- [ ] Member with virtual account
- [ ] Deposit ₦1,000 via virtual account
- [ ] Use deposited funds to join savings program
- [ ] Verify wallet balance decreases
- [ ] Verify savings balance increases

### 7.2 Loan Integration
- [ ] Apply for and receive loan
- [ ] Verify loan amount credited to wallet
- [ ] Use virtual account to repay loan
- [ ] Verify repayment processed

---

## 8. Performance Tests

### 8.1 Account Generation Speed
- [ ] Time account generation process
- [ ] Should complete within 10 seconds
- [ ] Log any timeouts

### 8.2 Webhook Response Time
- [ ] Make test deposit
- [ ] Measure time from transfer to credit
- [ ] Should be under 2 minutes typically
- [ ] Under 30 seconds best case

---

## 9. Security Tests

### 9.1 API Key Security
- [ ] Verify keys not exposed in frontend
- [ ] Verify keys encrypted in database
- [ ] Verify keys not in console logs
- [ ] Verify keys not in error messages

### 9.2 Authorization Tests
- [ ] Try accessing another member's virtual account
- [ ] Try generating account for another member
- [ ] All should fail with 403 Forbidden

### 9.3 Webhook Verification
- [ ] Send webhook without signature
- [ ] Send webhook with tampered signature
- [ ] Both should fail validation

---

## 10. Monitoring & Logging

### 10.1 Check Logs
- [ ] Review server logs for errors
- [ ] Check for `[v0]` debug statements
- [ ] Verify no sensitive data logged

### 10.2 Database Consistency
\`\`\`sql
-- Check for members with mismatched data
SELECT 
  id, 
  full_name,
  virtual_account_number,
  paystack_account_number,
  paystack_customer_code
FROM members
WHERE paystack_account_number IS NOT NULL
  AND paystack_customer_code IS NULL;
-- Should return no rows

-- Check for orphaned customer codes
SELECT 
  id,
  full_name, 
  paystack_customer_code
FROM members
WHERE paystack_customer_code IS NOT NULL
  AND paystack_account_number IS NULL;
-- Should return no rows
\`\`\`

---

## Common Issues & Solutions

### Issue 1: Account Generation Fails
**Symptoms:** Error message during generation

**Checks:**
- [ ] Verify Paystack API keys are correct
- [ ] Check Paystack account is live (not test mode)
- [ ] Verify Paystack business is verified
- [ ] Check API key permissions

**Solution:** Update API keys or contact Paystack support

---

### Issue 2: Deposits Not Crediting
**Symptoms:** Transfer successful but wallet not credited

**Checks:**
- [ ] Verify webhook is configured in Paystack
- [ ] Check webhook logs in Paystack dashboard
- [ ] Verify webhook URL is correct and accessible
- [ ] Check server logs for webhook errors
- [ ] Verify member's paystack_account_number matches transfer destination

**Solution:** 
- Fix webhook configuration
- Check member account number mapping
- Review webhook handler logs

---

### Issue 3: Duplicate Accounts
**Symptoms:** Member has two account numbers

**Checks:**
- [ ] Check both `virtual_account_number` and `paystack_account_number` fields
- [ ] Verify which is the real Paystack account

**Solution:**
- Keep the Paystack one (paystack_account_number)
- Update displays to prioritize Paystack account

---

## Test Sign-Off

### Pre-Production Checklist
- [ ] All administrator tests passed
- [ ] All member generation tests passed
- [ ] At least 3 successful real deposits tested
- [ ] All error handling tests passed
- [ ] All security tests passed
- [ ] Responsive design verified
- [ ] Performance acceptable
- [ ] Documentation complete
- [ ] Rollback plan ready

### Production Launch
- [ ] Move to live Paystack keys
- [ ] Update webhook URL to production
- [ ] Test with small real deposit
- [ ] Monitor first 10 member generations
- [ ] Monitor first 20 deposits
- [ ] Check logs for errors
- [ ] Have support team ready

---

## Success Criteria

The virtual account system is considered fully operational when:

1. ✅ 100% of account generations succeed
2. ✅ 100% of deposits credit within 2 minutes
3. ✅ No duplicate credits
4. ✅ No security vulnerabilities
5. ✅ All error cases handled gracefully
6. ✅ Mobile experience is smooth
7. ✅ Webhook reliability > 99%
8. ✅ Customer support tickets < 5% of users

---

## Continuous Monitoring

After launch, monitor:
- Daily account generation success rate
- Average deposit credit time
- Webhook failure rate
- Customer support tickets related to virtual accounts
- Database consistency checks (weekly)

Set up alerts for:
- Webhook response time > 5 minutes
- Account generation failure rate > 5%
- Any webhook signature verification failures
- Duplicate deposit attempts

---

## Support Resources

- **Paystack Dashboard:** https://dashboard.paystack.com
- **Paystack Support:** support@paystack.com
- **System Documentation:** `/docs/VIRTUAL_ACCOUNTS_SYSTEM.md`
- **Setup Guide:** `/docs/PAYSTACK_SETUP_GUIDE.md`
- **Member Guide:** `/docs/MEMBER_VIRTUAL_ACCOUNT_GUIDE.md`
