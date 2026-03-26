# Super Admin Authentication Testing & Diagnostics

## Overview

This document provides comprehensive testing procedures for the super admin authentication flow after implementing RLS simplification and middleware fixes.

## Session Diagnostic Flow

### 1. Super Admin Login Test

**Steps:**
1. Navigate to `/auth/login`
2. Click "Super Admin" tab
3. Enter super admin email and password
4. Submit login form

**Expected Flow:**
- Browser console should show: `[v0] resolve-role: Session check`
- Then: `[v0] resolve-role: Super admin lookup { found: true, error: null, status: 'active' }`
- Then: `[v0] resolve-role: Redirecting super admin to /auth/super_admin`
- Page redirects to `/auth/super_admin`

**Super Admin Page Diagnostics:**
- Browser console should show: `[v0] Super Admin Page: User retrieved { userId: '...', email: 'admin@example.com' }`
- Then: `[v0] Super admin lookup result { found: true, error: null, superAdminId: '...', role: 'manager', status: 'active' }`
- Then: `[v0] Super admin authenticated successfully: admin@example.com`
- Page loads and displays "System Overview" with correct organization statistics

**Welcome Message Verification:**
- OwnerNav component displays "Super Admin" label (not just generic welcome)
- User profile shows correct name and email
- Navigation menu is visible and functional

### 2. Session Persistence Test

**Steps:**
1. Complete super admin login (see test 1 above)
2. Once on `/auth/super_admin` page, click on different navigation links
3. Examples:
   - Click "Approvals" → Navigate to `/auth/super_admin/approvals`
   - Click "Organizations" → Navigate to `/auth/super_admin/organizations`
   - Click "Subscriptions" → Navigate to `/auth/super_admin/subscriptions`

**Expected Behavior:**
- Navigation works smoothly without any redirects back to `/auth/login`
- Each page loads with correct data for super admin
- No "No account found" errors appear
- Session persists across all pages

**If Redirect Occurs:**
- Browser console will show middleware logs
- Check if `[v0] Super Admin Page: User retrieved` shows null user
- Check if `[v0] Super admin lookup result` shows error message

### 3. Browser Refresh Test

**Steps:**
1. Login as super admin (test 1 above)
2. Navigate to `/auth/super_admin/approvals`
3. Refresh the page (F5 or Cmd+R)

**Expected Behavior:**
- Page stays at `/auth/super_admin/approvals` (no redirect)
- Data reloads correctly
- User session is maintained
- Browser console shows fresh `[v0]` logs for the refresh

### 4. Token Expiration Test (Optional)

**Steps:**
1. Login as super admin
2. Wait for token to expire (Supabase session typically 1 hour)
3. Try to navigate to a new page

**Expected Behavior:**
- Middleware detects expired session
- User is redirected to `/auth/login` with a message
- This is the INTENDED behavior for security

### 5. Cooperative Admin Test

**Steps:**
1. Navigate to `/auth/login`
2. Enter cooperative admin credentials
3. Submit login form

**Expected Flow:**
- `[v0] resolve-role: Session check` shows session valid
- `[v0] resolve-role: Organization admin lookup` should find org admin record
- Redirect to `/auth/cooperative` (not back to login)
- Page loads with organization dashboard

**If Redirect Occurs:**
- Check browser console for error in org lookup
- Check if organization status is 'active' or 'approved'
- Check if subscription_status is 'active' or 'trial'

### 6. Staff Member Test

**Steps:**
1. Navigate to `/{cooperative-slug}/loan/login`
2. Enter staff credentials (loan_officer, auditor, or accountant)
3. Submit login form

**Expected Behavior:**
- Middleware validates staff session
- User is redirected to appropriate staff dashboard
- Session persists without redirect loops

## RLS Verification

### Check Super Admin Can Read Own Record

**In Browser Console (after login):**
```javascript
// This should work (user can read own record)
const { data } = await supabase
  .from('super_admins')
  .select('*')
  .eq('user_id', '<current-user-id>')
  .single()
// Result: Should return the super admin record
```

### Check Organization Admin Can Read Own Record

**In Browser Console (after org admin login):**
```javascript
// This should work (user can read own record)
const { data } = await supabase
  .from('organization_admins')
  .select('*')
  .eq('user_id', '<current-user-id>')
  .single()
// Result: Should return the org admin record
```

## Troubleshooting

### Issue: "No account found. Please register or contact your administrator."

**Diagnosis:**
1. Check browser console for `[v0]` diagnostic logs
2. Look for error in role lookup: `error: 'some error message'`
3. Check if RLS policy is blocking the query

**Solutions:**
- Verify the user record exists in the appropriate table (super_admins, organization_admins, etc.)
- Verify the user's account status is 'active'
- Verify organization status is 'active' or 'approved' (not rejected/suspended)
- Clear browser cache and cookies, then login again

### Issue: Redirected Back to Login After Navigation

**Diagnosis:**
1. Check middleware logs in `/lib/supabase/proxy.ts`
2. Check if session is being lost between pages
3. Verify session cookies are persisted

**Solutions:**
- Check browser DevTools → Application → Cookies for Supabase session
- Verify `sb-access-token` and `sb-refresh-token` are present
- Try disabling browser extensions that may clear cookies
- Clear browser cache and login fresh

### Issue: Welcome Message Shows Generic Label Instead of "Super Admin"

**Diagnosis:**
1. Open browser console after login
2. Search for: `[v0] Super admin lookup result`
3. Check the `role` field: should be 'manager' or 'super_admin'

**Solutions:**
- Verify the super_admins table has correct role for this user
- If role is 'support' or other value, contact admin to update role
- Refresh the page to reload OwnerNav component with latest data

## Cleanup: Removing Diagnostics

After testing is complete and all flows work correctly, remove the console.log statements:

**Files to clean:**
1. `/app/auth/super_admin/page.tsx` — Remove all `console.log("[v0]"...` lines
2. `/app/api/auth/resolve-role/route.ts` — Remove all `console.log("[v0]"...` lines
3. Any other pages with temporary diagnostics

**Command to find remaining diagnostics:**
```bash
grep -r "console.log.*v0" app/ lib/
```

## Success Criteria

✅ Super admin logs in successfully  
✅ Welcome message displays "Super Admin" label  
✅ Navigation works without redirect loops  
✅ Session persists across all pages  
✅ Browser refresh maintains session  
✅ Other user roles (cooperative admin, staff) also work  
✅ Subscription-expired page shows for expired subscriptions  
✅ No RLS errors in browser console  
✅ All diagnostic logs are clean and removed
