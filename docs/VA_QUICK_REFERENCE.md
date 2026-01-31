# Virtual Accounts Quick Reference Card

## 🚀 Quick Start (5 Minutes)

### Administrator
\`\`\`bash
1. Login to cooperative dashboard
2. Go to Settings > Paystack
3. Enter API keys from Paystack
4. Save
5. Configure webhook in Paystack dashboard
\`\`\`

### Member
\`\`\`bash
1. Login to member portal
2. Go to Wallet
3. Click "Generate Virtual Account Number"
4. Wait 10 seconds
5. Done! Start receiving deposits
\`\`\`

---

## 📞 Quick Support

| Issue | Quick Fix |
|-------|-----------|
| "Paystack Integration Required" | Admin needs to add API keys in Settings |
| Account generation fails | Check API keys are live (not test) |
| Deposits not crediting | Verify webhook configured in Paystack |
| Wrong account name | Update member's name in profile |

---

## 🔑 API Keys Location

**Paystack Dashboard:**
- Settings > API Keys & Webhooks
- Copy Public Key: `pk_live_...`
- Copy Secret Key: `sk_live_...`

**Cooperative System:**
- Settings > Paystack Settings
- Paste keys and save

---

## 🌐 Webhook URL

\`\`\`
https://your-domain.com/api/webhooks/paystack
\`\`\`

**Events to enable:**
- ✅ charge.success
- ✅ transfer.success

---

## 💡 Key Features

✅ Real bank account numbers (not fake)  
✅ Works with ALL Nigerian banks  
✅ Instant crediting (30sec - 2min)  
✅ Automatic processing  
✅ Zero manual work  
✅ Secure & reliable  

---

## 🧪 Quick Test

\`\`\`bash
1. Generate account (member portal)
2. Open bank app
3. Transfer ₦100 to virtual account
4. Wait 1-2 minutes
5. Check wallet balance increased
6. ✅ Success!
\`\`\`

---

## 📊 Database Quick Check

\`\`\`sql
-- Check if member has Paystack account
SELECT 
  full_name,
  paystack_account_number,
  paystack_bank_name
FROM members 
WHERE email = 'member@email.com';

-- Check recent deposits
SELECT * FROM transactions 
WHERE transaction_type = 'savings_contribution'
ORDER BY created_at DESC 
LIMIT 5;

-- Check Paystack settings
SELECT organization_id, is_active 
FROM paystack_settings;
\`\`\`

---

## 🔍 Debug Checklist

**Account Generation Issues:**
- [ ] Paystack keys configured?
- [ ] Keys are live (not test)?
- [ ] Paystack business verified?
- [ ] Member email valid?

**Deposit Issues:**
- [ ] Webhook configured?
- [ ] Webhook URL correct?
- [ ] Account number matches?
- [ ] Check Paystack dashboard

---

## 📱 Contact

- **Paystack Support:** support@paystack.com
- **Paystack Dashboard:** dashboard.paystack.com
- **Documentation:** See /docs folder

---

## ⚡ Emergency Fixes

### Fix 1: Clear Error, Retry
\`\`\`typescript
// Members: Just click generate again
// Usually fixes temporary issues
\`\`\`

### Fix 2: Verify API Keys
\`\`\`bash
1. Admin: Go to Settings > Paystack
2. Delete current keys
3. Get new keys from Paystack
4. Save and try again
\`\`\`

### Fix 3: Check Webhook Logs
\`\`\`bash
1. Login to Paystack dashboard
2. Settings > Webhooks
3. Click on your webhook
4. View logs
5. Check for errors
\`\`\`

---

**Keep this card handy for quick reference!**
