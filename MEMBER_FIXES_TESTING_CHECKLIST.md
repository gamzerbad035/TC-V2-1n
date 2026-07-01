# Member Registration & Savings Fixes - Testing Checklist

## Pre-Testing Setup
- [ ] Pull latest code from repository
- [ ] Run `npm install` if needed
- [ ] Start dev server
- [ ] Clear browser cache
- [ ] Open DevTools (F12)
- [ ] Go to Console tab

---

## Issue 1: Signup Page Display ✓

### Test 1.1: Signup without Cooperative ID
**Steps**:
1. Get a valid registration link (format: `/member/signup?reg_id=REG######`)
2. Open in new browser window
3. Look at the cooperative information box

**Expected Result**:
- [ ] Cooperative name displays (e.g., "LULU PAY")
- [ ] Subtitle shows "Member Registration"
- [ ] NO cooperative ID (COOP11) visible
- [ ] Blue styling consistent

**Files Tested**:
- `app/member/signup/page.tsx`

**Notes**:
```
Register link format:
/member/signup?reg_id=REG835699
```

---

## Issue 2: Enrollment Page Fix ✓

### Test 2.1: Enrollment Page Loads with Menu
**Steps**:
1. Login as cooperative admin
2. Navigate to Enrollments page
3. Check for navigation menu and content

**Expected Result**:
- [ ] Page loads without "Failed to fetch" error
- [ ] CooperativeNav visible at top
- [ ] Breadcrumb/menu shows Enrollments is current page
- [ ] Stats cards display (Total, Active, Paused, Cancelled)
- [ ] Empty state shows if no enrollments

**Browser Console**:
- [ ] No 404 or 500 errors
- [ ] No "Failed to fetch" messages
- [ ] Can see page structure in DevTools

### Test 2.2: Enrollment Data Displays Correctly
**Steps**:
1. Stay on Enrollments page
2. Look at stats cards
3. If you have test data, verify counts

**Expected Result**:
- [ ] Stats cards show numbers correctly
- [ ] Paused count is not "undefined"
- [ ] Cancelled count is not "undefined"
- [ ] All numbers are integers

**Files Tested**:
- `app/auth/cooperative/enrollments/page.tsx`
- `components/cooperative/enrollments-manager.tsx`

---

## Issue 3: Dashboard Savings Visibility ✓

### Test 3.1: Dashboard No Savings Cards
**Steps**:
1. Login as member
2. Go to Dashboard
3. Look at stats section

**Expected Result**:
- [ ] Wallet Balance card shows (blue, top-left)
- [ ] Active Loans card shows (right side)
- [ ] Pending Apps card shows (far right)
- [ ] NO "Total Savings" card
- [ ] Cards are in 3-column layout (md: 3 cols)

### Test 3.2: No Savings Programs Section
**Steps**:
1. Scroll down dashboard
2. Look for "My Savings" section

**Expected Result**:
- [ ] NO "My Savings Programs" section
- [ ] NO list of enrollment programs
- [ ] "Recent Loans" section still shows
- [ ] "Available Services" section still shows

### Test 3.3: My Savings Button Still Works
**Steps**:
1. Look at quick actions (grid of 5 cards)
2. Find "My Savings" card
3. Click it

**Expected Result**:
- [ ] "My Savings" card visible in quick actions
- [ ] Clicking navigates to `/member/savings`
- [ ] Page loads with personal savings content

**Files Tested**:
- `app/api/member/dashboard/route.ts`
- `app/member/dashboard/page.tsx`

### Test 3.4: Services Page Shows Savings Programs
**Steps**:
1. Go to Services page
2. Look at tabs

**Expected Result**:
- [ ] Three tabs visible: Other Services, Loan Products, Savings Programs
- [ ] Savings Programs tab shows cooperative programs
- [ ] Can view/enroll in programs from there

**Files Tested**:
- Services page already had this - no changes needed

---

## Issue 4: Savings Deposit Error Handling ✓

### Test 4.1: Successful Deposit Logs
**Steps**:
1. Create a personal savings plan
2. Deposit funds to it successfully
3. Check DevTools Console

**Expected Result**:
- [ ] Deposit succeeds
- [ ] Toast shows success message
- [ ] No errors in console (or successful logs only)

### Test 4.2: Error Logging on Insufficient Balance
**Steps**:
1. Open personal savings
2. Try to deposit more than wallet has
3. Check Console for logs

**Expected Result**:
- [ ] Error message shows "Insufficient wallet balance"
- [ ] No API call made (validation on frontend)
- [ ] No console errors (expected behavior)

### Test 4.3: API Error Logging (Simulated)
**Steps**:
1. Open DevTools Network tab
2. Create savings plan
3. Start deposit
4. Simulate network error (throttle/offline)
5. Check Console tab

**Expected Result**:
- [ ] Console shows `[v0]` tagged logs
- [ ] Error message includes context:
  - `status: 500`
  - `error: "Failed to credit..."`
  - `savingsPlanId: "..."`
- [ ] Error message includes rollback info

**Files Tested**:
- `app/api/member/savings/[id]/deposit/route.ts`
- `components/member/member-savings.tsx`

### Test 4.4: Transaction Rollback Works
**Steps**:
1. Note wallet balance
2. Attempt deposit that will fail (DB error)
3. Check wallet wasn't charged

**Expected Result**:
- [ ] Error message shows
- [ ] Wallet balance unchanged
- [ ] Savings balance unchanged
- [ ] Console shows rollback logs

**Console Output Format**:
```
[v0] Deposit error: {
  status: 500,
  error: "Failed to credit savings",
  savingsPlanId: "..."
}

[v0] Savings update error: {
  error: "...",
  code: "...",
  walletId: "..."
}
```

---

## Integration Testing

### Test I.1: Full Member Lifecycle
**Steps**:
1. Register via signup link
2. Complete profile
3. View dashboard
4. View services (should see programs)
5. Create personal savings
6. Deposit to savings
7. Check history

**Expected Result**:
- [ ] All steps work
- [ ] Dashboard clean (no programs)
- [ ] Services shows programs
- [ ] Personal savings works
- [ ] No errors

### Test I.2: Admin Enrollments View
**Steps**:
1. Admin login
2. Go to Enrollments
3. View all sections
4. Check stats

**Expected Result**:
- [ ] Page loads
- [ ] Menu visible
- [ ] Stats display
- [ ] Can view members if any

### Test I.3: Multiple Users
**Steps**:
1. Login as Member A
2. Check dashboard
3. Logout
4. Login as Member B
5. Check dashboard
6. Logout
7. Login as Admin
8. Check Enrollments

**Expected Result**:
- [ ] Each user sees correct data
- [ ] No cross-contamination
- [ ] Proper auth checks

---

## Browser Compatibility Testing

### Desktop Browsers
- [ ] Chrome/Chromium (latest)
- [ ] Firefox (latest)
- [ ] Safari (latest)
- [ ] Edge (latest)

### Mobile Browsers
- [ ] Chrome Mobile
- [ ] Safari iOS
- [ ] Firefox Mobile

### Tests on Each Browser
- [ ] Signup page displays correctly
- [ ] Dashboard loads
- [ ] Services page accessible
- [ ] Console logs visible (F12)

---

## Edge Cases Testing

### Edge Case 1: Zero Balance Wallet
**Steps**:
1. Set wallet balance to 0
2. Try to deposit
3. Check error

**Expected Result**:
- [ ] Clear error: "Insufficient wallet balance"
- [ ] No API call
- [ ] No partial charge

### Edge Case 2: Negative Amount
**Steps**:
1. Try to enter -100 as amount
2. Click deposit

**Expected Result**:
- [ ] Input validation prevents it
- [ ] Or clear error: "Invalid amount"

### Edge Case 3: Empty Amount
**Steps**:
1. Leave amount field empty
2. Try to deposit

**Expected Result**:
- [ ] Button disabled
- [ ] Clear message: "Please enter an amount"

### Edge Case 4: Very Large Amount
**Steps**:
1. Enter 999,999,999,999 as amount
2. Try to deposit

**Expected Result**:
- [ ] Input accepts it
- [ ] Shows "Insufficient balance" error
- [ ] No transaction attempt

---

## Performance Testing

### Test P.1: Page Load Times
**Steps**:
1. Open DevTools Network tab
2. Load Dashboard
3. Note load time
4. Load Services page
5. Note load time

**Expected Result**:
- [ ] Dashboard loads in < 2 seconds
- [ ] Services loads in < 2 seconds
- [ ] No waterfall delays

### Test P.2: Data Fetching
**Steps**:
1. Open Console
2. Watch for API calls
3. Verify requests complete

**Expected Result**:
- [ ] Dashboard API called once
- [ ] Services API called once
- [ ] No duplicate requests
- [ ] All data loads

---

## Documentation Verification

### Test D.1: Code Comments
**Steps**:
1. Read source code files
2. Check comments are clear

**Expected Result**:
- [ ] Code changes well documented
- [ ] Error handling explained
- [ ] No orphaned comments

### Test D.2: This Checklist Completeness
**Steps**:
1. Go through each test
2. Verify instructions are clear

**Expected Result**:
- [ ] All tests can be followed
- [ ] All expected results clear
- [ ] No ambiguity

---

## Post-Testing Sign-Off

### QA Sign-Off
- [ ] All tests passed
- [ ] No critical bugs
- [ ] No regressions
- [ ] Documentation complete
- [ ] Ready for deployment

**QA Tester**: _________________ **Date**: _________

### Product Review
- [ ] UX improved as planned
- [ ] User flows work correctly
- [ ] Error messages clear
- [ ] No unexpected behaviors

**Product Manager**: _____________ **Date**: _________

### Technical Review
- [ ] Code quality acceptable
- [ ] Error handling robust
- [ ] Logging sufficient
- [ ] Performance acceptable

**Tech Lead**: __________________ **Date**: _________

---

## Deployment Checklist

Pre-Deployment:
- [ ] All tests passed
- [ ] No console errors
- [ ] Code reviewed and approved
- [ ] Database migrations (if any) tested

Deployment:
- [ ] Deploy to staging first
- [ ] Run tests in staging
- [ ] Get stakeholder approval
- [ ] Deploy to production
- [ ] Monitor error logs

Post-Deployment:
- [ ] Check production logs
- [ ] Verify features working
- [ ] Monitor user feedback
- [ ] Document any issues

---

## Notes & Issues Found

(Use this section during testing)

### Issue Found #1
- **What**: 
- **Steps to Reproduce**: 
- **Expected**: 
- **Actual**: 
- **Severity**: [ ] Critical [ ] High [ ] Medium [ ] Low
- **Status**: [ ] Open [ ] Fixed [ ] Wontfix

### Issue Found #2
- **What**: 
- **Steps to Reproduce**: 
- **Expected**: 
- **Actual**: 
- **Severity**: [ ] Critical [ ] High [ ] Medium [ ] Low
- **Status**: [ ] Open [ ] Fixed [ ] Wontfix

---

**Last Updated**: 2026-04-05
**Version**: 1.0
**Status**: Ready for Testing
