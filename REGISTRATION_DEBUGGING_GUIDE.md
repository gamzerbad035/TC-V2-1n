# Member Registration Link - Debugging & Troubleshooting Guide

## Quick Start: How Registration Works

### For Cooperatives (Admins)
1. Go to Dashboard → "Member Registration" section
2. Copy the Registration Link or Registration ID
3. Share with members via email, SMS, or messaging

### For Members
1. Click the registration link or navigate to `/member/signup?reg_id=REG######`
2. Enter Registration ID if needed: `REG######`
3. Fill out the signup form
4. Account is created and pending approval

---

## Common Error Messages & Solutions

### Error 1: "Invalid signup link. Please contact your cooperative administrator for a valid registration link."

**Causes:**
- Registration ID not in URL
- Incorrect parameter name used
- Empty or missing `reg_id` parameter

**Solutions:**
```
✓ Check URL format: /member/signup?reg_id=REG######
✓ Registration ID should be 9 characters: REG + 6 digits
✓ Verify parameter name is "reg_id" (case-sensitive in URL)
✓ No spaces or special characters in Registration ID
```

**Debugging:**
- Open browser DevTools (F12) → Console
- Look for "[v0]" logs showing what's being sent to API
- Check if registrationIdParam is captured: `console.log("[v0]")`

---

### Error 2: "Invalid registration ID format. Expected format: REG######"

**Causes:**
- Registration ID doesn't match format REG######
- Typo or incomplete ID
- Using old cooperative_id instead of member_registration_id

**Solutions:**
```
✓ Format MUST be: REG followed by 6 digits (e.g., REG835699)
✓ Copy directly from dashboard - don't manually type
✓ Use member_registration_id, NOT cooperative_id
✓ Check for extra spaces or special characters
```

**Debugging:**
- Dashboard shows the correct format in blue box
- API validates format with regex: `/^REG\d{6}$/`
- Look for "[v0] Registration lookup failed" in browser console

---

### Error 3: "Organization not found. Please verify the registration link is correct."

**Causes:**
- No organization with this member_registration_id exists
- Registration ID was changed or corrupted
- Database doesn't have the organizations table
- The organization was deleted

**Solutions:**
```
✓ Verify registration ID matches dashboard display exactly
✓ Check organization exists: SELECT * FROM organizations WHERE member_registration_id = 'REGXXXXXX'
✓ Ensure organizations table has member_registration_id column
✓ Verify org status is 'active' or 'approved'
```

**Debugging:**
```sql
-- Test query to verify:
SELECT id, name, cooperative_id, member_registration_id, status 
FROM organizations 
WHERE member_registration_id = 'REG835699'
LIMIT 1;
```

If no results, the ID doesn't exist in database.

---

### Error 4: "This cooperative's registration is currently [pending/suspended]. Please contact the administrator."

**Causes:**
- Organization status is not 'active' or 'approved'
- Organization is in pending, suspended, or inactive state
- Newly created organization hasn't been activated

**Solutions:**
```
✓ Contact TrustCoop to activate organization
✓ Wait for approval if status is 'pending'
✓ Check if subscription needs renewal
✓ Admin should verify org status in database
```

**Debugging:**
```sql
SELECT id, name, status, subscription_status FROM organizations WHERE id = 'ORG_ID';
```

---

### Error 5: "This cooperative's subscription is not active. Please contact the administrator."

**Causes:**
- Subscription payment is overdue
- Subscription has been cancelled
- Trial period expired without payment

**Solutions:**
```
✓ Admin must complete subscription payment
✓ Go to Dashboard → Settings → Billing
✓ Process payment to activate registration
✓ Contact support@trustcoopapp.com for help
```

---

## Browser Console Debugging

### Enable Debug Logging

The system automatically logs to console with `[v0]` prefix. Open DevTools to see:

```javascript
// Copy this entire flow into browser console to test:

// 1. Check if URL has registration_id
const params = new URLSearchParams(window.location.search);
console.log("[v0] URL params:", {
  reg_id: params.get('reg_id'),
  registration_id: params.get('registration_id'),
  coop: params.get('coop')
});

// 2. Test API directly
const testRegId = "REG835699"; // Replace with actual ID
fetch(`/api/cooperative/verify?registration_id=${testRegId}`)
  .then(r => r.json())
  .then(d => console.log("[v0] API Response:", d))
  .catch(e => console.error("[v0] API Error:", e));
```

### Expected Console Output

**Success flow:**
```
[v0] Starting cooperative verification with registration ID: REG835699
[v0] API URL: /api/cooperative/verify?registration_id=REG835699
[v0] Verification response received {
  status: 200
  success: true
  hasOrg: true
  error: null
  debugInfo: { timestamp: "2024-04-01T10:30:00Z", lookupMethod: "registration_id" }
}
[v0] Organization verified successfully {
  orgName: "LULU PAY"
  orgId: "14b8b8aa-80f4-45e4-a797-60760bf6a2aa"
  regId: "REG835699"
}
```

**Failure flow:**
```
[v0] No registration ID in URL
// OR
[v0] Registration lookup failed {
  method: "member_registration_id"
  registrationId: "REG835699"
  timestamp: "2024-04-01T10:30:00Z"
}
[v0] Verification response received {
  status: 404
  error: "Organization not found. Please verify the registration link is correct."
  debugInfo: { hint: "Check that the registration link contains a valid registration ID (REG######)" }
}
```

---

## Database Verification

### Check if Migration Applied

```sql
-- Verify member_registration_id column exists
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'organizations' AND column_name = 'member_registration_id';

-- Should return: column_name: "member_registration_id", data_type: "character varying"
```

### Check if Indexes Created

```sql
SELECT indexname FROM pg_indexes WHERE tablename = 'organizations' AND indexname LIKE '%member_registration%';
```

### View Sample Data

```sql
SELECT 
  id, 
  name, 
  cooperative_id, 
  member_registration_id, 
  status, 
  subscription_status,
  created_at
FROM organizations 
ORDER BY created_at DESC 
LIMIT 5;
```

---

## API Response Debugging

### Check API Endpoint

```bash
# Test via curl
curl "http://localhost:3000/api/cooperative/verify?registration_id=REG835699"

# Should return JSON with:
{
  "success": true,
  "organization": {
    "id": "...",
    "name": "...",
    "cooperative_id": "...",
    "member_registration_id": "REG835699"
  }
}
```

### Check Status Codes

- **200 OK**: Registration verified successfully
- **400 Bad Request**: Invalid format or missing params
- **403 Forbidden**: Organization exists but is not active
- **404 Not Found**: Organization doesn't exist
- **500 Server Error**: Database or server issue

---

## Full Registration Flow Test

### Step 1: Get Registration ID

From dashboard or database:
```sql
SELECT member_registration_id FROM organizations WHERE name = 'LULU PAY';
-- Result: REG835699
```

### Step 2: Build Registration Link

```
https://yourdomain.com/member/signup?reg_id=REG835699
```

### Step 3: Test Link Verification

Click link and watch browser console for `[v0]` logs, OR test via API:

```javascript
fetch('/api/cooperative/verify?registration_id=REG835699')
  .then(r => r.json())
  .then(console.log)
```

### Step 4: Complete Signup

Fill out form and register

### Step 5: Verify Account Created

```sql
SELECT id, email, status, member_id FROM members WHERE email = 'newmember@example.com';
```

---

## Frequently Asked Questions

**Q: Why can't I find the registration link?**
A: It's in the Cooperative Dashboard under "Member Registration" section. Look for the blue card with a Share2 icon.

**Q: Can I change the registration ID?**
A: No, it's auto-generated during organization creation. You can regenerate by contacting support.

**Q: Do I need to create a new link for each member?**
A: No! One link works for multiple members. Each person creates their own account.

**Q: What if a member loses the link?**
A: They can get it from the dashboard "Member Registration" section anytime.

**Q: Is the link permanent?**
A: Yes, registration links never expire.

**Q: Can I track which members used the link?**
A: Check the Members page to see all registered members and their signup dates.

---

## Support Resources

- **Documentation**: See REGISTRATION_LINK_ANALYSIS.md
- **Dashboard**: Cooperative Dashboard → Member Registration section
- **Console Logs**: Browser DevTools (F12) → Console tab, search for `[v0]`
- **Email Support**: support@trustcoopapp.com
- **Database**: Query organizations table for registration_id validation

