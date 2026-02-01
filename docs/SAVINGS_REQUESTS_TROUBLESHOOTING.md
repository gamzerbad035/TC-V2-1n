# Savings Requests - Quick Troubleshooting Guide

## Common Issues and Solutions

### Issue 1: "Failed to fetch requests" Error

**Symptoms:**
- Red error alert appears on page
- Message: "Failed to fetch requests"

**Quick Fixes:**
1. Click the "Try Again" button in the error alert
2. Check your internet connection
3. Wait for auto-retry (happens 2 times automatically)
4. Click "Refresh" button in the header

**Root Causes:**
- Network connectivity issues
- Server timeout (request > 15 seconds)
- Database connection problems
- API service temporarily down

**Developer Actions:**
\`\`\`bash
# Check API logs
grep "Error fetching requests" logs/*.log

# Test API directly
curl -H "Authorization: Bearer TOKEN" \
  https://your-domain.com/api/cooperative/savings-requests

# Check database connection
# Verify Supabase project is running
\`\`\`

---

### Issue 2: Requests Not Showing After Creation

**Symptoms:**
- Member creates a savings request
- Request doesn't appear in admin panel

**Quick Fixes:**
1. Click the "Refresh" button
2. Wait 5 seconds and reload the page
3. Check if you're looking at the right tab (Pending vs Reviewed)

**Root Causes:**
- Data not yet synchronized
- Wrong organization filter
- Request created for different organization
- RLS policy blocking view

**Developer Actions:**
\`\`\`sql
-- Check if request exists
SELECT * FROM savings_contribution_requests 
WHERE organization_id = 'YOUR_ORG_ID'
ORDER BY created_at DESC LIMIT 10;

-- Check request status
SELECT status, COUNT(*) 
FROM savings_contribution_requests 
WHERE organization_id = 'YOUR_ORG_ID'
GROUP BY status;
\`\`\`

---

### Issue 3: Member Names Showing as "Unknown Member"

**Symptoms:**
- Request shows but member name is "Unknown Member"

**Quick Fixes:**
1. Check if member record exists in database
2. Verify member has valid `full_name` or `first_name`/`last_name`
3. Refresh the page

**Root Causes:**
- Member record deleted but request remains
- Name fields are NULL in database
- Member ID mismatch

**Developer Actions:**
\`\`\`sql
-- Check member data
SELECT id, full_name, first_name, last_name, email 
FROM members 
WHERE id IN (
  SELECT member_id FROM savings_contribution_requests 
  WHERE member_id IS NOT NULL
);

-- Fix missing names
UPDATE members 
SET full_name = CONCAT(first_name, ' ', last_name)
WHERE full_name IS NULL 
  AND first_name IS NOT NULL;
\`\`\`

---

### Issue 4: "Request Already Processed" Error

**Symptoms:**
- Trying to approve/reject request
- Error: "Request already processed"

**Quick Fixes:**
1. Refresh the page to see updated status
2. Check "Reviewed" tab to see if request was already handled
3. Another admin may have processed it

**Root Causes:**
- Request status already changed
- Race condition (multiple admins reviewing same request)
- Page data out of sync

**Developer Actions:**
\`\`\`sql
-- Check request status and history
SELECT id, status, reviewed_at, reviewed_by 
FROM savings_contribution_requests 
WHERE id = 'REQUEST_ID';

-- If stuck, manually reset (use carefully!)
UPDATE savings_contribution_requests 
SET status = 'pending', reviewed_at = NULL, reviewed_by = NULL
WHERE id = 'REQUEST_ID' AND status != 'pending';
\`\`\`

---

### Issue 5: Insufficient Balance Errors

**Symptoms:**
- Approving contribution request fails
- Error: "Insufficient wallet balance"

**Quick Fixes:**
1. Verify member's wallet balance
2. Check if amount is correct
3. Ask member to fund wallet first

**Root Causes:**
- Member wallet balance < requested amount
- Wallet not created for member
- Balance calculation error

**Developer Actions:**
\`\`\`sql
-- Check wallet balance
SELECT m.full_name, w.balance, scr.amount
FROM members m
JOIN member_wallets w ON w.member_id = m.id
JOIN savings_contribution_requests scr ON scr.member_id = m.id
WHERE scr.id = 'REQUEST_ID';

-- Fund wallet manually (if needed)
UPDATE member_wallets 
SET balance = balance + 10000 
WHERE member_id = 'MEMBER_ID';
\`\`\`

---

### Issue 6: Slow Loading Times

**Symptoms:**
- Page takes > 5 seconds to load
- Multiple retries happening

**Quick Fixes:**
1. Check internet connection speed
2. Clear browser cache
3. Try on different browser/device

**Root Causes:**
- Large number of requests (> 1000)
- Slow database queries
- Network latency
- Server overload

**Developer Actions:**
\`\`\`sql
-- Check request count
SELECT COUNT(*) FROM savings_contribution_requests 
WHERE organization_id = 'YOUR_ORG_ID';

-- Optimize: Archive old reviewed requests
-- Move reviewed requests older than 6 months to archive table

-- Add indexes if missing
CREATE INDEX IF NOT EXISTS idx_scr_org_status_created 
ON savings_contribution_requests(organization_id, status, created_at DESC);
\`\`\`

---

### Issue 7: Auto-Retry Loop

**Symptoms:**
- Page keeps retrying
- Shows "Auto-retry attempt 1 of 2..."
- Never succeeds

**Quick Fixes:**
1. Hard refresh page (Ctrl + Shift + R)
2. Clear browser cache
3. Check if API is actually down

**Root Causes:**
- Persistent network issue
- API endpoint completely down
- CORS error
- Authentication token expired

**Developer Actions:**
\`\`\`javascript
// Check browser console for errors
// Look for:
// - CORS errors
// - 401 Unauthorized
// - Network timeouts

// Test auth token
localStorage.getItem('supabase.auth.token')

// Clear and re-login
localStorage.clear()
// Then login again
\`\`\`

---

### Issue 8: Wrong Organization's Requests Showing

**Symptoms:**
- Seeing requests from different cooperative
- Request count doesn't match expectations

**Quick Fixes:**
1. Log out and log back in
2. Verify you're admin of correct organization
3. Check organization ID in settings

**Root Causes:**
- Organization filter not working
- Admin associated with multiple orgs
- RLS policy error

**Developer Actions:**
\`\`\`sql
-- Check admin's organizations
SELECT oa.organization_id, o.name 
FROM organization_admins oa
JOIN organizations o ON o.id = oa.organization_id
WHERE oa.user_id = 'USER_ID';

-- Verify request organization
SELECT scr.organization_id, o.name, COUNT(*)
FROM savings_contribution_requests scr
JOIN organizations o ON o.id = scr.organization_id
WHERE scr.organization_id = 'YOUR_ORG_ID'
GROUP BY scr.organization_id, o.name;
\`\`\`

---

## Quick Diagnostic Commands

### Check System Health:
\`\`\`bash
# API Status
curl -I https://your-domain.com/api/cooperative/savings-requests

# Database Connection
psql -h YOUR_DB_HOST -U postgres -c "SELECT 1"

# Recent Errors (check logs)
tail -f logs/error.log | grep "savings-requests"
\`\`\`

### Browser Console Checks:
\`\`\`javascript
// Check for API calls
// Open DevTools → Network tab
// Filter: "savings-requests"
// Look for status codes

// Check auth state
console.log(localStorage.getItem('supabase.auth.token'))

// Manual API test
fetch('/api/cooperative/savings-requests')
  .then(r => r.json())
  .then(console.log)
  .catch(console.error)
\`\`\`

### Database Health Checks:
\`\`\`sql
-- Request statistics
SELECT 
  status,
  COUNT(*) as count,
  SUM(amount) as total_amount
FROM savings_contribution_requests
WHERE organization_id = 'YOUR_ORG_ID'
GROUP BY status;

-- Recent activity
SELECT 
  DATE(created_at) as date,
  COUNT(*) as requests
FROM savings_contribution_requests
WHERE created_at > NOW() - INTERVAL '7 days'
GROUP BY DATE(created_at)
ORDER BY date DESC;

-- Pending requests older than 7 days
SELECT id, member_id, amount, created_at
FROM savings_contribution_requests
WHERE status = 'pending' 
  AND created_at < NOW() - INTERVAL '7 days'
ORDER BY created_at;
\`\`\`

---

## Emergency Procedures

### If Requests Completely Broken:

1. **Immediate Workaround:**
   - Use database admin panel (Supabase Dashboard)
   - Manually review and update requests
   - Communicate with members via phone/email

2. **Temporary Fix:**
   \`\`\`sql
   -- Reset all pending requests older than 1 hour
   UPDATE savings_contribution_requests
   SET status = 'pending'
   WHERE status = 'pending' 
     AND created_at < NOW() - INTERVAL '1 hour';
   \`\`\`

3. **Full System Reset:**
   - Restart API server
   - Clear all caches
   - Verify database connections
   - Check environment variables

### Contact Information:

**Technical Support:**
- Email: tech-support@trustcoop.com
- Phone: +234-XXX-XXX-XXXX
- Hours: 24/7

**Escalation:**
- Critical issues: Immediate escalation
- Data loss risks: Stop all operations
- Security concerns: Contact security team

---

## Monitoring Checklist

Daily checks:
- [ ] Pending requests count reasonable
- [ ] No errors in logs (last 24 hours)
- [ ] Average response time < 2 seconds
- [ ] All reviewed requests have reviewer info
- [ ] No requests stuck in pending > 7 days

Weekly checks:
- [ ] Database backup successful
- [ ] Request volume trends normal
- [ ] No unusual patterns in rejections
- [ ] Member feedback on process

Monthly checks:
- [ ] Archive old reviewed requests
- [ ] Review and optimize database queries
- [ ] Update documentation
- [ ] Train new admins on process

---

## Best Practices

### For Admins:
1. Review requests within 24 hours
2. Always add notes when rejecting
3. Verify member identity before approval
4. Check wallet balance before approving contributions
5. Use refresh button after processing batch

### For Developers:
1. Monitor error logs daily
2. Set up alerts for repeated failures
3. Keep admin client credentials secure
4. Test changes in staging first
5. Document any schema changes
6. Maintain backup procedures

### For System Operators:
1. Regular database maintenance
2. Monitor API performance
3. Keep dependencies updated
4. Review security logs
5. Plan for scale (> 10,000 requests/month)

---

## Success Metrics

The system is working well when:
- ✅ 95%+ requests load without error
- ✅ Average load time < 2 seconds
- ✅ Retry rate < 5%
- ✅ Zero data loss incidents
- ✅ Admin satisfaction > 4/5
- ✅ Member wait time < 24 hours

---

## Additional Resources

- [Full Fix Documentation](./SAVINGS_REQUESTS_FIXES.md)
- [API Documentation](./API_REFERENCE.md)
- [Database Schema](./DATABASE_SCHEMA.md)
- [User Guide](./USER_GUIDE.md)
