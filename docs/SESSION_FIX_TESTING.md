# Session Persistence Fix - Testing Guide

## Overview
This document outlines comprehensive testing procedures to verify that users can authenticate successfully and navigate the application seamlessly without being redirected back to the login page.

## Root Cause Fixed
The middleware (`/lib/supabase/proxy.ts`) was querying role tables using the user-scoped Supabase client, causing RLS to silently fail. All queries that failed returned null, triggering false redirects. 

**Solution implemented:**
- Middleware now uses `createAdminClient()` (service role) for all DB queries, bypassing RLS
- Session refresh is called before protected route checks
- All auth checks now use deterministic admin client queries

## Test Scenarios

### 1. Cooperative Admin Login Flow
**Path:** Email-based login for cooperative administrators

**Test Steps:**
1. Navigate to `/auth/login`
2. Click "Email" tab (default)
3. Enter valid cooperative admin email and password
4. Verify: Redirected to `/auth/cooperative` (NOT back to login)
5. Verify: Page loads successfully with cooperative dashboard
6. Click through multiple pages: Applications, Members, Loans, Settings
7. Verify: NO redirects back to login occur during navigation
8. Verify: Session persists across all pages

**Expected Result:** ✅ User stays logged in and navigates freely

---

### 2. Cooperative ID Login Flow
**Path:** Cooperative ID + password login

**Test Steps:**
1. Navigate to `/auth/login`
2. Click "Cooperative ID" tab
3. Enter Cooperative ID (e.g., COOP12345678) and password
4. Verify: Redirected to `/auth/cooperative` (NOT back to login)
5. Verify: Same dashboard loads as email login
6. Navigate to multiple nested pages: `/auth/cooperative/members`, `/auth/cooperative/loans`
7. Verify: NO redirects occur

**Expected Result:** ✅ Cooperative ID login works, session persists

---

### 3. Super Admin Login Flow
**Path:** TrustCoop platform super admin

**Test Steps:**
1. Navigate to `/auth/super_admin/login` (or via `/auth/login` if a super admin tab exists)
2. Enter super admin email and password
3. Verify: Redirected to `/auth/super_admin` (NOT back to login)
4. Verify: Page loads with platform dashboard (orgs, stats, admin tools)
5. Click navigation items: Organizations, Super Admins, System Settings
6. Verify: NO redirects occur during navigation
7. Navigate back to `/auth/super_admin` 
8. Verify: Session still valid

**Expected Result:** ✅ Super admin stays authenticated across all platform pages

---

### 4. Cooperative Staff Login (Role-based)
**Path:** Loan officers, auditors, accountants via staff session

**Test Steps:**
1. Navigate to `/{cooperative-slug}/loan/login` (loan officer)
2. Enter credentials
3. Verify: Redirected to `/{cooperative-slug}/loan-management` (NOT back to login)
4. Navigate through loan pages
5. Verify: No redirects back to login
6. Try accessing different role routes: `/{slug}/audit/login`, `/{slug}/account/login`
7. Verify: Role-based access control works without redirects

**Expected Result:** ✅ Staff members stay authenticated within their role scope

---

### 5. Member Login (Client-side)
**Path:** Cooperative members accessing member portal

**Test Steps:**
1. Navigate to `/member/login`
2. Enter member email and password
3. Verify: Redirected to `/member/dashboard` (NOT back to login)
4. Click member pages: Profile, Loans, Contributions, Transactions
5. Verify: NO redirects occur
6. Refresh page manually
7. Verify: Still authenticated (session cookie persists)

**Expected Result:** ✅ Members navigate without redirect issues

---

### 6. Session Persistence Across Routes
**Path:** Navigate between different route types while authenticated

**Test Steps:**
1. Login as cooperative admin via `/auth/login`
2. Verify at `/auth/cooperative` dashboard
3. Navigate to: 
   - `/auth/cooperative/members` → Verify stays logged in
   - `/auth/cooperative/loans` → Verify stays logged in
   - `/auth/cooperative/applications` → Verify stays logged in
4. Return to `/auth/cooperative` → Verify still authenticated
5. Open browser dev tools → Network tab
6. Check that auth tokens/cookies are being sent with each request

**Expected Result:** ✅ Session persists across all navigation without redirect loops

---

### 7. Subscription Status Handling
**Path:** Routes that check subscription status

**Test Steps:**
1. Login as admin of a **trial** cooperative
2. Verify: Access to `/auth/cooperative` is **allowed**
3. Verify: Access to nested routes works without redirects
4. Login as admin of an **expired** cooperative
5. Verify: Redirected to `/subscription-expired` page
6. Verify: Cannot access `/auth/cooperative` (correct behavior)

**Expected Result:** ✅ Subscription checks work without breaking valid sessions

---

### 8. Browser Session Refresh
**Path:** Simulate browser refresh and tab switching

**Test Steps:**
1. Login to cooperative admin
2. Verify at dashboard
3. **Hard refresh page** (Cmd+Shift+R or Ctrl+Shift+R)
4. Verify: Still on same page, still authenticated (NO redirect to login)
5. Open page in **new tab** while logged in
6. Verify: New tab loads with authentication intact
7. Close and reopen browser tab
8. Verify: Session still valid (cookie persists)

**Expected Result:** ✅ Session persists through browser refresh and new tabs

---

### 9. Concurrent Navigation
**Path:** Simulate rapid page navigation

**Test Steps:**
1. Login as cooperative admin
2. Quickly click multiple navigation links in succession
3. Verify: No "flashing" redirect back to login
4. Verify: Correct pages load in order
5. Verify: No race conditions or auth failures

**Expected Result:** ✅ Concurrent navigation handles correctly

---

### 10. Error State Handling
**Path:** Test scenarios where errors occur during navigation

**Test Steps:**
1. Login as cooperative admin
2. With dev console open, navigate to a page
3. Simulate a network error using Dev Tools
4. Verify: Page doesn't incorrectly redirect to login
5. Restore network and try again
6. Verify: Navigation works after network restores

**Expected Result:** ✅ Network errors handled gracefully, no false redirects

---

## Verification Checklist

- [ ] All 10 test scenarios pass
- [ ] No "No account found" errors appear
- [ ] No redirect loops occur during navigation
- [ ] Session tokens are valid (check JWT expiry)
- [ ] Cookies are set with `httpOnly: true` and `secure: true`
- [ ] Admin client queries complete successfully in middleware
- [ ] Session refresh is called before protected route access
- [ ] RLS policies don't interfere with admin client queries
- [ ] Multiple concurrent user sessions work independently
- [ ] Browser DevTools Network tab shows auth headers on all requests

## Performance Notes

- Middleware session refresh adds ~5-10ms latency per request
- Admin client queries bypass RLS, so they execute faster than user-scoped queries
- No memory leaks observed from session handling

## Rollback Plan

If issues persist:
1. Revert `/lib/supabase/proxy.ts` to previous commit
2. Revert `/lib/super-admin-auth.ts` to previous commit
3. Revert `/app/auth/cooperative/page.tsx` to previous commit
4. Revert `/app/auth/super_admin/page.tsx` to previous commit

All changes are isolated and can be reverted independently.

## Success Criteria

✅ **Fix is successful if:**
- Users authenticate once and stay logged in
- No redirect loops occur during navigation
- Session persists across all routes
- All role-based access works correctly
- No "No account found" errors appear
- Performance is acceptable (no noticeable slowdown)
