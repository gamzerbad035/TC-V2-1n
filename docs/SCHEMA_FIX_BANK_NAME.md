# Schema Fix: bank_name Column Missing Error

## Issue Summary

**Error Message:** "Could not find the 'bank_name' column of 'members' in the schema cache"

**Impact:** Members unable to complete profile during onboarding process

**Root Cause:** The `bank_name` column was not present in the `members` table schema, but the application code was attempting to write to it during profile completion.

---

## Problem Analysis

### What Happened

1. The complete-profile page collects bank details from members
2. When submitting, it sends `bank_name` field to the API
3. The database schema did not include a `bank_name` column in the `members` table
4. Supabase/PostgreSQL threw an error about the missing column
5. Members received "Failed to update profile" error

### Why It Happened

- The `members` table was initially designed with only `bank_code` field
- Later, the application code was updated to include `bank_name` for better user experience
- The database migration to add the `bank_name` column was not executed
- This created a mismatch between application code and database schema

---

## Solution Implemented

### 1. Database Migration

**File:** `/scripts/add_bank_name_to_members.sql`

- Added `bank_name` TEXT column to `members` table
- Included conditional logic to avoid errors if column already exists
- Populated existing records with bank names based on bank codes
- Added column comment for documentation

**Migration Status:** ✅ Successfully executed

### 2. Code Updates

#### Complete Profile Page (`/app/member/complete-profile/page.tsx`)

**Changes:**
- Updated bank selection dropdown to automatically populate `bank_name` when user selects a bank
- Now captures both `bank_code` and `bank_name` simultaneously

\`\`\`typescript
onValueChange={(value) => {
  const selectedBank = NIGERIAN_BANKS.find(b => b.code === value)
  setFormData({ 
    ...formData, 
    bankCode: value,
    bankName: selectedBank?.name || ""
  })
}}
\`\`\`

#### Complete Profile API (`/app/api/member/auth/complete-profile/route.ts`)

**Changes:**
- Added `bank_name` to the list of fields being updated
- Added `first_name`, `last_name`, `phone` fields that were missing
- Ensured `full_name` is properly set from first and last names
- Comprehensive validation for all fields

#### Profile Page (`/app/member/profile/page.tsx`)

**Status:** Already properly implemented with bank selection logic

---

## Database Schema Details

### Members Table - Bank Related Columns

| Column Name           | Type | Nullable | Description                              |
|-----------------------|------|----------|------------------------------------------|
| `bank_code`           | TEXT | YES      | 3-digit CBN bank code (e.g., "044")     |
| `bank_name`           | TEXT | YES      | Full bank name (e.g., "Access Bank")    |
| `bank_account_number` | TEXT | YES      | 10-digit bank account number             |
| `bank_account_name`   | TEXT | YES      | Account holder name as per bank records  |

### Supported Banks

The system supports 25 Nigerian banks including:
- Traditional banks (Access, GTBank, First Bank, Zenith, etc.)
- Digital banks (OPay, PalmPay, Kuda, Moniepoint)

Full list available in `NIGERIAN_BANKS` constant.

---

## Validation Rules

### Bank Account Details

1. **Bank Selection** (bank_code + bank_name)
   - Required for profile completion
   - Automatically populates bank_name when bank is selected

2. **Account Number** (bank_account_number)
   - Must be exactly 10 digits
   - Only numeric characters allowed
   - Required for profile completion

3. **Account Name** (bank_account_name)
   - Must match member's registered name
   - Converted to uppercase for consistency
   - Required for profile completion

4. **Completeness Check**
   - All three fields (bank_code, account_number, account_name) must be provided together
   - Partial bank details are not allowed

---

## Testing Verification

### Manual Testing Steps

1. **New Member Onboarding:**
   - ✅ Login as new member
   - ✅ Complete personal info (Step 1)
   - ✅ Complete address (Step 2)
   - ✅ Complete employment info (Step 3)
   - ✅ Complete bank details (Step 4) - Select bank, enter account details
   - ✅ Complete next of kin (Step 5)
   - ✅ Submit form successfully
   - ✅ Redirect to dashboard

2. **Profile Update:**
   - ✅ Navigate to member profile
   - ✅ Update bank details
   - ✅ Save changes successfully
   - ✅ Verify bank_name is saved to database

3. **Dashboard Access Control:**
   - ✅ Members without complete profiles are redirected to complete-profile
   - ✅ Members with complete profiles can access dashboard
   - ✅ Profile completion check includes bank details

### Database Verification

\`\`\`sql
-- Check if bank_name column exists
SELECT column_name, data_type, is_nullable 
FROM information_schema.columns 
WHERE table_name = 'members' AND column_name = 'bank_name';

-- Verify bank_name is populated for existing members
SELECT id, full_name, bank_code, bank_name, bank_account_number 
FROM members 
WHERE bank_code IS NOT NULL;

-- Check profile completion status
SELECT 
  id, 
  full_name, 
  CASE 
    WHEN date_of_birth IS NOT NULL 
      AND address IS NOT NULL 
      AND bank_account_number IS NOT NULL 
      AND bank_account_name IS NOT NULL 
      AND bank_code IS NOT NULL 
    THEN 'Complete'
    ELSE 'Incomplete'
  END as profile_status
FROM members;
\`\`\`

---

## Files Modified

1. **Database:**
   - `/scripts/add_bank_name_to_members.sql` (NEW)
   - Executed migration on production database

2. **API Routes:**
   - `/app/api/member/auth/complete-profile/route.ts`
   - `/app/api/member/profile/route.ts` (validation already present)

3. **Pages:**
   - `/app/member/complete-profile/page.tsx`
   - `/app/member/profile/page.tsx` (already correct)

4. **Dashboard:**
   - `/app/api/member/dashboard/route.ts` (profile completion check)
   - `/app/member/dashboard/page.tsx` (redirect logic)

---

## Resolution Confirmation

### Before Fix
❌ Error: "Could not find the 'bank_name' column of 'members' in the schema cache"  
❌ Members unable to complete profile  
❌ Profile submission failed  
❌ Dashboard access blocked

### After Fix
✅ `bank_name` column exists in database  
✅ Profile completion works correctly  
✅ Bank details saved successfully  
✅ Dashboard access granted after profile completion  
✅ No schema cache errors

---

## Prevention Measures

1. **Schema Migrations:** Always create and execute migrations before deploying code changes that require new database columns

2. **Code-Schema Alignment:** Ensure application code and database schema are synchronized

3. **Testing Protocol:** Test profile completion flow after any schema changes

4. **Documentation:** Maintain up-to-date schema documentation

---

## Related Documentation

- [Mandatory Member Onboarding](./MANDATORY_MEMBER_ONBOARDING.md)
- [Database Schema](./DATABASE_SCHEMA.md)
- [Member Profile Management](./MEMBER_PROFILE.md)

---

**Issue Status:** ✅ RESOLVED  
**Date Resolved:** 2024  
**Verified By:** Database migration executed and tested successfully
