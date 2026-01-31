# Profile Update Troubleshooting Guide

## Quick Diagnostic Steps

### Step 1: Check Browser Console
\`\`\`javascript
// Open browser DevTools (F12) and look for:
[v0] Profile update request: { memberId: "...", fields: [...] }
[v0] Submitting profile update...
\`\`\`

### Step 2: Check Server Logs
\`\`\`javascript
// Look for these log entries:
[v0] Profile update request: { memberId, fields }
[v0] Validation errors: [...]
[v0] Updating member with data: [...]
[v0] Profile updated successfully for member: ...
\`\`\`

### Step 3: Check Network Tab
- Status Code should be 200 for success, 400 for validation errors, 500 for server errors
- Response body contains `error`, `details`, and `validationErrors` fields

---

## Common Error Messages

### "At least first name or last name is required"

**Cause**: Both first_name and last_name are empty or whitespace

**Solution**:
1. Enter at least one name field
2. Ensure no leading/trailing spaces
3. Check that name isn't just spaces

**Code Location**: 
- Client: `/app/member/profile/page.tsx` line ~82
- Server: `/app/api/member/profile/route.ts` line ~140

---

### "Phone number must be 10-15 digits"

**Cause**: Invalid phone number format

**Valid Formats**:
- `08012345678`
- `+234 801 234 5678`
- `+234-801-234-5678`
- `(234) 801-234-5678`

**Invalid Formats**:
- `abc123` (contains letters)
- `12345` (too short)
- `123456789012345678` (too long)

**Solution**:
1. Remove any letters or special characters except `+`, `-`, `()`, spaces
2. Ensure length is between 10-15 characters
3. Use standard Nigerian format: `+234 XXX XXX XXXX`

---

### "You must be at least 18 years old"

**Cause**: Date of birth indicates age < 18

**Solution**:
1. Check date is in format YYYY-MM-DD
2. Verify birth year is correct
3. Ensure user is actually 18+ years old
4. If correct age but still fails, check system date/timezone

**Calculation**:
\`\`\`javascript
const age = today.getFullYear() - new Date(date_of_birth).getFullYear()
if (age < 18) → ERROR
\`\`\`

---

### "Bank account number must be exactly 10 digits"

**Cause**: Account number is not 10 digits

**Solution**:
1. Verify account number from bank statement
2. Remove any spaces or dashes
3. Ensure it's exactly 10 numeric digits
4. Nigerian bank accounts are always 10 digits

**Auto-Formatting**: Input automatically removes non-digits

---

### "All bank details must be provided together"

**Cause**: Partial bank details provided (e.g., account number but no bank name)

**Required Fields** (all or none):
- Bank Name (from dropdown)
- Account Number (10 digits)
- Account Holder Name

**Solution**:
1. Fill all three bank fields
2. OR clear all three bank fields
3. Don't leave any bank field partially filled

---

### "Monthly income must be a positive number"

**Cause**: Invalid income value

**Valid Values**:
- `50000`
- `150000.50`
- Empty (optional field)

**Invalid Values**:
- `-1000` (negative)
- `abc` (text)
- `1,000,000` (with commas)

**Solution**:
1. Enter numeric value only
2. No commas or currency symbols
3. Use `.` for decimals, not `,`
4. Leave empty if not providing income

---

### "Failed to update profile" (Generic)

**Cause**: Server-side error without specific validation failure

**Diagnostic Steps**:
1. Check server logs for detailed error
2. Look for database constraint violations
3. Check RLS policy compliance
4. Verify session is valid

**Common Causes**:
- Database connection issue
- RLS policy blocking update
- Unexpected data type
- Missing required field at DB level

**Solution**:
1. Try logging out and back in
2. Check network connectivity
3. Contact support with error timestamp
4. Check browser console for detailed error

---

## Validation Error Codes

| Code | Meaning | Action |
|------|---------|--------|
| `23502` | NOT NULL constraint violated | Ensure full_name is being set |
| `23505` | UNIQUE constraint violated | Value already exists (e.g., duplicate member_id) |
| `42703` | Column doesn't exist | Check field names match schema |
| `22P02` | Invalid input syntax | Check data type (e.g., string in numeric field) |

---

## Browser-Specific Issues

### Safari
- Issue: Date picker format differences
- Solution: Use ISO format YYYY-MM-DD

### Firefox
- Issue: Stricter CORS enforcement
- Solution: Ensure `credentials: "include"` in fetch

### Mobile Browsers
- Issue: Virtual keyboard overlapping fields
- Solution: Scroll to field on focus

---

## Network Issues

### "Network error. Please check your connection"

**Cause**: Fetch request failed before reaching server

**Check**:
1. Internet connectivity
2. API endpoint accessibility
3. CORS configuration
4. Firewall/proxy blocking

**Solution**:
\`\`\`javascript
// Test API manually
curl -X GET https://your-domain.com/api/member/profile \
  -H "Cookie: your-session-cookie"
\`\`\`

---

## Database Issues

### RLS Policy Blocking Update

**Symptoms**:
- User is authenticated
- Validation passes
- Update still fails

**Check RLS Policy**:
\`\`\`sql
-- Verify policy exists
SELECT * FROM pg_policies 
WHERE tablename = 'members' 
AND cmd = 'UPDATE';

-- Should show:
-- policyname: "Members can update their own profile"
-- qual: (user_id = auth.uid())
\`\`\`

**Solution**:
- Verify user_id matches auth.uid()
- Check member record has correct user_id
- Ensure auth session is valid

---

## Testing Commands

### Test Validation (Browser Console)
\`\`\`javascript
// Test phone validation
const phone = "+234 801 234 5678"
const valid = /^[0-9+\-\s()]{10,15}$/.test(phone)
console.log("Phone valid:", valid)

// Test age calculation
const dob = "2000-01-01"
const age = new Date().getFullYear() - new Date(dob).getFullYear()
console.log("Age:", age, "Valid:", age >= 18)

// Test bank account
const account = "0123456789"
const valid = /^\d{10}$/.test(account)
console.log("Account valid:", valid)
\`\`\`

### Test API Directly
\`\`\`bash
# Get profile
curl -X GET https://your-domain.com/api/member/profile \
  -H "Cookie: your-session-cookie"

# Update profile
curl -X PUT https://your-domain.com/api/member/profile \
  -H "Content-Type: application/json" \
  -H "Cookie: your-session-cookie" \
  -d '{
    "first_name": "John",
    "last_name": "Doe",
    "phone": "+234 801 234 5678"
  }'
\`\`\`

---

## Error Log Analysis

### Example Good Request
\`\`\`
[v0] Profile update request: { memberId: "abc-123", fields: ["first_name", "last_name", "phone"] }
[v0] Updating member with data: ["first_name", "last_name", "full_name", "phone"]
[v0] Profile updated successfully for member: abc-123
\`\`\`

### Example Validation Failure
\`\`\`
[v0] Profile update request: { memberId: "abc-123", fields: ["phone", "bank_account_number"] }
[v0] Validation errors: ["Phone number must be 10-15 digits", "Bank account number must be exactly 10 digits"]
\`\`\`

### Example Database Error
\`\`\`
[v0] Profile update request: { memberId: "abc-123", fields: ["first_name"] }
[v0] Updating member with data: ["first_name", "full_name"]
[v0] Database update error: { code: "23502", message: "null value in column 'full_name' violates not-null constraint" }
\`\`\`

---

## Recovery Steps

### If Update Fails Repeatedly
1. Log out completely
2. Clear browser cache and cookies
3. Log back in
4. Try update again
5. If still fails, contact support

### If Data Corruption Suspected
\`\`\`sql
-- Check member record directly
SELECT id, full_name, first_name, last_name, phone, email
FROM members
WHERE id = 'member-id';

-- Verify full_name is set
SELECT id, full_name
FROM members
WHERE full_name IS NULL OR full_name = '';
\`\`\`

### Emergency Fix (Admin Only)
\`\`\`sql
-- Fix missing full_name
UPDATE members
SET full_name = COALESCE(
  TRIM(first_name || ' ' || last_name),
  first_name,
  last_name,
  'Unknown'
)
WHERE full_name IS NULL OR full_name = '';
\`\`\`

---

## Performance Issues

### Slow Profile Save

**Check**:
1. Network latency (check Network tab)
2. Database query performance
3. Server load

**Optimize**:
- Reduce payload size
- Add database indexes
- Use connection pooling

---

## Contact Support

**When to Contact Support**:
- Error persists after following troubleshooting steps
- Database error codes appear
- Validation passes but update still fails
- Data appears corrupted

**Information to Provide**:
1. Member ID
2. Timestamp of error
3. Browser console logs
4. Screenshot of error message
5. Steps to reproduce

---

*Last Updated: 2026-01-31*
