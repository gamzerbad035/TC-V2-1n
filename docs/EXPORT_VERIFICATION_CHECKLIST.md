# Export Functionality: Verification Checklist

## Pre-Deployment Testing

### ✓ Core Functionality Tests

- [ ] **Full Report Export**
  - Navigate to Reports page
  - Click Export → Full Report
  - Verify file downloads
  - Open in Excel/LibreOffice
  - Verify all sections: Summary, Members, Loans, Transactions

- [ ] **Individual Export Types**
  - [ ] Members export (Check format and data)
  - [ ] Loans export (Check currency formatting)
  - [ ] Transactions export (Check date formatting)
  - [ ] Summary export (Check metrics calculations)

- [ ] **Data Formatting**
  - [ ] Currency shows as ₦150,000.00
  - [ ] Dates formatted as MM/DD/YYYY HH:MM:SS AM/PM
  - [ ] Member/Loan/Transaction IDs present
  - [ ] Status fields correctly mapped

---

### ✓ Error Handling Tests

- [ ] **Not Logged In**
  - Don't log in
  - Try to export
  - Should see: "You are not logged in. Please log in and try again."

- [ ] **Not Organization Admin**
  - Log in as non-admin user
  - Try to export
  - Should see: "You don't have permission to export this data. Only organization admins can export."

- [ ] **Organization Not Found**
  - Manually modify URL to invalid org ID
  - Try to export
  - Should see: "Organization not found. Please refresh and try again."

- [ ] **Network Failure (Simulate)**
  - Open DevTools → Network tab
  - Throttle connection (slow 3G)
  - Export data
  - Should retry automatically and succeed
  - Check console for retry messages

---

### ✓ Filename Sanitization Tests

Test with organization names containing special characters:

- [ ] Org Name: `Company & Co.`
  - Export file should be: `Company___Co._Export_date.csv`

- [ ] Org Name: `Test/Org:Name`
  - Export file should be: `Test_Org_Name_Export_date.csv`

- [ ] Org Name: `"Quoted" Name`
  - Export file should be: `_Quoted__Name_Export_date.csv`

- [ ] Org Name: `Org<Test>Name|Special`
  - Export file should: Work without error

---

### ✓ Data Quality Tests

- [ ] **No NaN Values**
  - Export should not contain "NaN"
  - Invalid numbers should be empty

- [ ] **No Infinity Values**
  - Export should not contain "Infinity" or "-Infinity"
  - Invalid numbers should be empty

- [ ] **No Array Corruption**
  - Arrays should be joined with semicolons: `value1; value2; value3`
  - Not JSON strings: `[object Object]`

- [ ] **No Line Breaks in Cells**
  - Multi-line text should be single line
  - Line breaks replaced with spaces

- [ ] **Proper CSV Quoting**
  - Fields with commas should be quoted: `"City, State"`
  - Quotes inside should be escaped: `"Quote: ""Hello"""`

---

### ✓ Field Mapping Tests

**Members Export:**
\`\`\`
Column Headers → Data Fields
Member ID → member_id
Full Name → full_name
Email → email
Phone → phone
Status → status
Account Balance → account_balance
Total Deposits → total_deposits
Joined Date → joined_date
\`\`\`

- [ ] All headers present
- [ ] All data fields populated
- [ ] No empty columns
- [ ] Correct column order

**Loans Export:**
\`\`\`
Loan ID → loan_id
Member ID → member_id
Amount → amount
Interest Rate → interest_rate
Duration (Months) → duration_months
Status → status
Disbursed Date → disbursed_date
Due Date → due_date
Repayment Status → repayment_status
\`\`\`

- [ ] All headers present
- [ ] All data fields populated
- [ ] No empty columns
- [ ] Correct column order

**Transactions Export:**
\`\`\`
Transaction ID → transaction_id
Member ID → member_id
Type → type
Amount → amount
Status → status
Balance After → balance_after
Date → date
Description → description
\`\`\`

- [ ] All headers present
- [ ] All data fields populated
- [ ] No empty columns
- [ ] Correct column order

---

### ✓ Large Dataset Tests

- [ ] **100+ Members**
  - Organization with 100+ members
  - Export members
  - Verify all exported
  - Check no timeouts

- [ ] **50+ Loans**
  - Organization with 50+ loans
  - Export loans
  - Verify all exported
  - Check data accuracy

- [ ] **1000+ Transactions**
  - Organization with 1000+ transactions
  - Export transactions
  - Verify no data loss
  - Check performance (should complete in < 10s)

---

### ✓ UI/UX Tests

- [ ] **Export Button State**
  - Button enabled initially
  - Button disabled during export
  - Button shows loader icon
  - Button re-enables after export

- [ ] **Dropdown Menu**
  - Menu opens when clicked
  - All export types visible
  - Correct counts shown (Members (X), Loans (Y), etc.)
  - Menu closes after selection

- [ ] **Toast Notifications**
  - Success toast shows after export
  - Toast includes file name/count
  - Failure toast shows error message
  - Toast auto-dismisses after 5 seconds

- [ ] **Console Logging**
  - Check DevTools console (F12)
  - Verify no sensitive data logged
  - Verify request IDs present
  - Verify no unhandled exceptions

---

### ✓ Browser Compatibility

- [ ] **Chrome/Edge (Latest)**
  - Export works
  - Download triggers correctly
  - No console errors

- [ ] **Firefox (Latest)**
  - Export works
  - Download triggers correctly
  - No console errors

- [ ] **Safari (Latest)**
  - Export works
  - Download triggers correctly
  - No console errors

- [ ] **Mobile (iPhone/Android)**
  - Export button visible
  - Export triggers download
  - File accessible in Files/Downloads

---

### ✓ Security Tests

- [ ] **Permission Isolation**
  - User A (Admin of Org A) exports
  - User B (Admin of Org B) cannot see Org A data
  - Each user sees only their organization's data

- [ ] **No Sensitive Data**
  - Export should NOT contain:
    - User passwords
    - API keys
    - Tokens
    - Secret values
  - Check CSV for these strings: `password`, `token`, `secret`, `api_key`

- [ ] **Audit Logging**
  - Export completes
  - Check `system_activity_logs` table
  - Verify export activity logged
  - Verify user email recorded
  - Verify record count recorded

---

### ✓ Error Recovery Tests

- [ ] **Retry on Transient Failure**
  - Simulate network timeout
  - Export should auto-retry
  - Check console for "Retrying export"
  - Export should eventually succeed

- [ ] **Specific Error Messages**
  - [ ] 401 error shows login message
  - [ ] 403 error shows permission message
  - [ ] 404 error shows org not found message
  - [ ] 400 error shows validation message
  - [ ] 500 error with automatic retry message

---

### ✓ Performance Tests

Use browser DevTools Network tab:

- [ ] **Export Response Time**
  - Members (100 records): < 2 seconds
  - Loans (50 records): < 2 seconds
  - Transactions (1000 records): < 5 seconds
  - Full Report: < 10 seconds

- [ ] **File Size**
  - Members (100 records): < 100 KB
  - Loans (50 records): < 50 KB
  - Transactions (1000 records): < 500 KB
  - Full Report: < 1 MB

- [ ] **Memory Usage**
  - No spike in memory during export
  - Memory released after download completes
  - No memory leaks during repeated exports

---

### ✓ Integration Tests

- [ ] **Audit Log Integration**
  - Export completes
  - Activity logged with correct action type
  - Requestimestamp correct
  - Export metadata saved

- [ ] **Organization Data Isolation**
  - Export respects organization_id filter
  - No cross-org data leakage
  - Admin of Org A cannot access Org B data

- [ ] **User Authentication**
  - Export requires valid session
  - Expired session blocked
  - Invalid token blocked

---

## Post-Deployment Monitoring

### ✓ Metrics to Watch

Within 1 hour of deployment:
- [ ] Export success rate > 95%
- [ ] No spike in error logs
- [ ] Response times normal
- [ ] No rate limit issues
- [ ] User feedback positive

Within 24 hours:
- [ ] Success rate maintained > 95%
- [ ] Monitor for recurring errors
- [ ] Check export sizes are reasonable
- [ ] Verify audit logs populated
- [ ] Monitor database performance

### ✓ Error Monitoring

Monitor for these error codes:
- [ ] FETCH_ERROR - Database fetch failed
- [ ] VALIDATION_ERROR - Data validation failed
- [ ] EXPORT_ERROR - Export generation failed
- [ ] UNKNOWN - Unexpected error

Alert if:
- [ ] Any error code occurs > 5 times/hour
- [ ] Success rate drops below 90%
- [ ] Response time exceeds 30 seconds

---

## Rollback Criteria

Rollback immediately if:
- [ ] Users unable to export (< 80% success rate)
- [ ] Export data is corrupted/incomplete
- [ ] Server crashes during exports
- [ ] Sensitive data exposed in exports
- [ ] Users report data loss from exports

Rollback process:
\`\`\`bash
# Revert specific files
git revert <commit-hash>

# Or revert entire release
git rollback <tag>

# Redeploy previous version
npm run deploy:staging
\`\`\`

---

## Sign-Off Checklist

**All tests completed successfully:**
- [ ] Core functionality works
- [ ] Error handling correct
- [ ] Data quality verified
- [ ] Security validated
- [ ] Performance acceptable
- [ ] Browser compatible
- [ ] No sensitive data exposed

**Ready for production:**
- [ ] QA team approval
- [ ] Product team approval
- [ ] Ops team approval
- [ ] Deployment scheduled
- [ ] Rollback plan documented
- [ ] Monitoring alerts configured

---

## Test Environment Setup

Before starting tests:

\`\`\`bash
# Ensure test organization has data
- [ ] 50+ members
- [ ] 20+ loans
- [ ] 500+ transactions
- [ ] Mixed statuses (active, pending, completed)

# Create test user accounts
- [ ] Admin user in test org
- [ ] Non-admin user in test org
- [ ] Admin user in different org
- [ ] Super admin user

# Test network conditions
- [ ] Open DevTools Network tab
- [ ] Set throttling: Slow 3G
- [ ] Run export tests
- [ ] Verify retry works
\`\`\`

---

## Execution Record

| Test | Date | Tester | Result | Notes |
|------|------|--------|--------|-------|
| Full Report Export | | | | |
| Members Export | | | | |
| Error Handling | | | | |
| Filename Sanitization | | | | |
| Large Dataset | | | | |
| Security | | | | |
| Performance | | | | |
| Browser Compat | | | | |

---

## Sign-Off

**QA Team:**
- Name: ________________
- Date: ________________
- Signature: ________________

**Product Team:**
- Name: ________________
- Date: ________________
- Signature: ________________

**Ops Team:**
- Name: ________________
- Date: ________________
- Signature: ________________

---

**Document Version:** 1.0  
**Last Updated:** January 29, 2026  
**Status:** Ready for Testing
