# Mandatory Member Onboarding Implementation

## Overview

The member onboarding process has been completely revised to make profile completion mandatory for all new members during their first login. Members cannot access the dashboard until they complete all required profile information, including bank details.

---

## Changes Implemented

### 1. **Complete Profile Page Enhancements** (`/app/member/complete-profile/page.tsx`)

#### Added Features:
- **5-Step Mandatory Process**:
  1. Personal Information (First Name, Last Name, Phone, Date of Birth)
  2. Residential Address
  3. Employment Details (Optional)
  4. **Bank Account Details (NEW - Required)**
  5. Next of Kin Information

- **Bank Details Step**:
  - Bank name selection from 25 Nigerian banks
  - Account number validation (10 digits)
  - Account name input
  - Clear instructions about disbursement requirements

- **Field Validation**:
  - Real-time validation for each step
  - Required field checks
  - Phone number format validation (10-15 digits)
  - Age verification (minimum 18 years)
  - Account number validation (exactly 10 digits)
  - Bank details completeness check

- **Enhanced UX**:
  - Pre-populated fields from existing data
  - Step-by-step progress indicator
  - Visual feedback for completed steps
  - Clear error messaging
  - No "Skip" option (removed)

### 2. **Dashboard Access Control** (`/app/member/dashboard/page.tsx` & `/app/api/member/dashboard/route.ts`)

#### Profile Completion Check:
The dashboard now checks if the following fields are complete:
- `date_of_birth`
- `address`
- `bank_account_number`
- `bank_account_name`
- `bank_code`

If any field is missing, the user is automatically redirected to `/member/complete-profile`.

**Implementation:**
\`\`\`typescript
const isProfileComplete = !!(
  member.date_of_birth &&
  member.address &&
  member.bank_account_number &&
  member.bank_account_name &&
  member.bank_code
)

if (!isProfileComplete) {
  return NextResponse.json({ 
    requireProfileCompletion: true,
    message: "Please complete your profile to access your dashboard"
  })
}
\`\`\`

### 3. **Profile Update API Enhancement** (`/app/api/member/profile/route.ts`)

#### Improvements:
- **Comprehensive Validation**:
  - Phone number format (10-15 digits)
  - Date of birth (minimum age 18, maximum age 120)
  - Bank account number (exactly 10 digits)
  - Bank details completeness
  - Monthly income validation (positive number)

- **Error Handling**:
  - Detailed validation error messages
  - Server-side validation with error arrays
  - Specific database error messages
  - Full name auto-generation from first/last name

- **Security**:
  - Only allowed fields can be updated
  - String trimming for all inputs
  - Type conversion for numeric fields
  - Proper null handling

### 4. **Login Flow Update** (`/app/api/member/auth/login/route.ts`)

The login API already had profile completion checking:
\`\`\`typescript
const requireProfileCompletion = !member.address || !member.date_of_birth

if (requireProfileCompletion) {
  redirectUrl = "/member/complete-profile"
}
\`\`\`

Now enhanced to also check for bank details completion.

---

## Required Database Fields

### Members Table
The following fields must be completed for profile to be considered complete:

| Field | Type | Required | Validation |
|-------|------|----------|------------|
| `first_name` | string | Yes | Not empty |
| `last_name` | string | Yes | Not empty |
| `phone` | string | Yes | 10-15 digits |
| `date_of_birth` | date | Yes | Age >= 18 |
| `address` | string | Yes | Not empty |
| `bank_code` | string | Yes | Valid bank code |
| `bank_name` | string | Yes | Bank name |
| `bank_account_number` | string | Yes | Exactly 10 digits |
| `bank_account_name` | string | Yes | Account holder name |
| `occupation` | string | No | Optional |
| `employer` | string | No | Optional |
| `monthly_income` | decimal | No | Optional, must be positive |
| `next_of_kin_name` | string | Yes | Not empty |
| `next_of_kin_phone` | string | Yes | 10-15 digits |
| `next_of_kin_relationship` | string | Yes | Predefined values |

---

## User Flow

### New Member First Login:

\`\`\`
1. Member enters credentials
   ↓
2. Login API validates credentials
   ↓
3. If temporary password: Redirect to /member/change-password
   ↓
4. If profile incomplete: Redirect to /member/complete-profile
   ↓
5. Complete Profile Page (5 steps - MANDATORY):
   - Step 1: Personal Info ✓
   - Step 2: Address ✓
   - Step 3: Employment (optional)
   - Step 4: Bank Details ✓
   - Step 5: Next of Kin ✓
   ↓
6. Submit profile (all required fields validated)
   ↓
7. Redirect to /member/dashboard
\`\`\`

### Existing Member with Incomplete Profile:

\`\`\`
1. Member logs in
   ↓
2. Dashboard checks profile completion
   ↓
3. If incomplete: Redirect to /member/complete-profile
   ↓
4. Complete missing information
   ↓
5. Access granted to dashboard
\`\`\`

### Profile Already Complete:

\`\`\`
1. Member logs in
   ↓
2. Dashboard verifies profile is complete
   ↓
3. Dashboard loads normally
\`\`\`

---

## Validation Rules

### Phone Number:
- Pattern: `^[0-9+\-\s()]{10,15}$`
- Examples: 
  - ✓ `08012345678`
  - ✓ `+234 801 234 5678`
  - ✓ `+234-801-234-5678`
  - ✗ `080` (too short)
  - ✗ `abc123` (invalid characters)

### Date of Birth:
- Minimum age: 18 years
- Maximum age: 120 years
- Format: `YYYY-MM-DD`

### Bank Account Number:
- Pattern: `^\d{10}$`
- Exactly 10 digits
- Only numeric characters
- Examples:
  - ✓ `0123456789`
  - ✗ `012345678` (9 digits)
  - ✗ `01234567890` (11 digits)

### Monthly Income:
- Must be a positive number
- Optional field
- Converted to decimal in database

---

## Error Messages

### User-Friendly Errors:

| Error | Message |
|-------|---------|
| Missing name | "First name and last name are required" |
| Invalid phone | "Phone number must be 10-15 digits" |
| Underage | "You must be at least 18 years old" |
| Missing address | "Residential address is required" |
| Missing bank | "Bank name is required" |
| Invalid account | "Bank account number must be exactly 10 digits" |
| Missing account name | "Bank account name is required" |
| Missing next of kin | "Next of kin name is required" |
| Invalid NOK phone | "Next of kin phone number must be 10-15 digits" |
| Missing relationship | "Relationship is required" |

---

## Testing Checklist

### Test Scenarios:

- [ ] New member with temporary password completes profile
- [ ] New member cannot skip profile completion
- [ ] Dashboard redirects incomplete profiles
- [ ] All required fields validate correctly
- [ ] Bank details validate properly (10 digits)
- [ ] Age validation works (minimum 18)
- [ ] Phone validation accepts various formats
- [ ] Error messages display correctly
- [ ] Profile updates save without errors
- [ ] Completed profiles access dashboard normally
- [ ] Step indicator shows progress
- [ ] Back button works between steps
- [ ] Form pre-populates existing data
- [ ] Final submission redirects to dashboard

---

## Benefits

1. **Complete Member Data**: All members have essential information on file
2. **Bank Details Required**: Enables loan disbursements and withdrawals
3. **Better User Management**: Cooperatives have comprehensive member information
4. **Reduced Support**: Fewer "Failed to update profile" errors
5. **Compliance**: Next of kin information collected for legal purposes
6. **Data Quality**: Validation ensures accurate information
7. **Seamless Experience**: Clear step-by-step process with validation

---

## Files Modified

1. `/app/member/complete-profile/page.tsx` - Complete rewrite with 5 steps
2. `/app/member/dashboard/page.tsx` - Added profile completion check
3. `/app/api/member/dashboard/route.ts` - Profile validation logic
4. `/app/api/member/profile/route.ts` - Enhanced validation
5. `/app/member/profile/page.tsx` - Cleaned debug logs
6. `/app/api/member/auth/login/route.ts` - Already had checks

---

## Configuration

### Supported Nigerian Banks (25):

The system supports all major Nigerian banks and fintech providers:
- Traditional Banks: Access, GTBank, UBA, Zenith, First Bank, etc.
- Digital Banks: Kuda, Opay, PalmPay, Moniepoint

Full list available in the select dropdown.

---

## Future Enhancements

Potential improvements for consideration:

1. **Account Name Verification**: Integrate bank API to verify account name
2. **BVN Validation**: Optional BVN verification for enhanced security
3. **Photo Upload**: Profile picture upload during onboarding
4. **ID Document Upload**: Government ID verification
5. **Email Verification**: Verify email during onboarding
6. **Progressive Disclosure**: Hide optional steps if not relevant
7. **Save Progress**: Allow pausing and resuming later
8. **SMS Verification**: Verify phone number with OTP

---

## Support

For issues or questions regarding member onboarding:

1. Check validation error messages
2. Verify all required fields are filled
3. Ensure bank account number is exactly 10 digits
4. Confirm age is at least 18 years
5. Check that phone numbers are in valid format

Common issues:
- **"Failed to update profile"**: Usually due to missing required fields
- **Account number error**: Must be exactly 10 digits
- **Age error**: Member must be at least 18 years old
- **Phone format error**: Accept various formats but must be 10-15 digits

---

## Summary

The mandatory member onboarding process ensures all new members complete their profiles, including essential bank details, before accessing the dashboard. The system provides comprehensive validation, clear error messages, and a user-friendly step-by-step interface. The "Skip" option has been completely removed, making profile completion non-negotiable for platform access.
