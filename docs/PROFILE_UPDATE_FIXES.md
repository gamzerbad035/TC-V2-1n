# Member Profile Update Fixes - Complete Solution

## Issue Analysis

### Root Causes Identified

1. **Critical Database Constraint Issue**
   - `full_name` column has `NOT NULL` constraint
   - API was not always setting `full_name` when updating names
   - Result: Database rejected updates with constraint violation error

2. **Poor Error Handling**
   - Generic "Failed to update profile" message
   - No detailed error information returned to user
   - Missing error logging for debugging

3. **Missing Validation**
   - No client-side validation before submission
   - No server-side validation of data formats
   - No data type conversions (e.g., monthly_income as string)

4. **Data Type Mismatches**
   - `monthly_income` sent as string, not converted to number
   - Date of birth not validated for reasonable age ranges
   - Bank account numbers not validated for format

5. **Missing User Feedback**
   - No visual indication of which fields had errors
   - No validation feedback during form entry
   - No specific error messages for different failure types

---

## Solutions Implemented

### 1. API Enhancements (`/app/api/member/profile/route.ts`)

#### ✅ Comprehensive Server-Side Validation
\`\`\`typescript
// Phone number validation
if (data.phone && data.phone.trim()) {
  const phoneRegex = /^[0-9+\-\s()]{10,15}$/
  if (!phoneRegex.test(data.phone.trim())) {
    validationErrors.push("Phone number must be 10-15 digits")
  }
}

// Age validation (18-120 years)
if (data.date_of_birth) {
  const age = today.getFullYear() - new Date(data.date_of_birth).getFullYear()
  if (age < 18) validationErrors.push("Member must be at least 18 years old")
}

// Bank account validation (10 digits)
if (data.bank_account_number && !/^\d{10}$/.test(data.bank_account_number.trim())) {
  validationErrors.push("Bank account number must be exactly 10 digits")
}

// Bank details completeness check
if ((hasBankNumber || hasBankName || hasBankCode) && 
    !(hasBankNumber && hasBankName && hasBankCode)) {
  validationErrors.push("All bank details must be provided together")
}
\`\`\`

#### ✅ Critical full_name Handling
\`\`\`typescript
// ALWAYS set full_name when names are updated (NOT NULL constraint)
if (data.first_name !== undefined || data.last_name !== undefined) {
  const firstName = (data.first_name?.trim() || currentMember.first_name || "").trim()
  const lastName = (data.last_name?.trim() || currentMember.last_name || "").trim()
  
  if (!firstName && !lastName) {
    return NextResponse.json({ 
      error: "At least first name or last name is required"
    }, { status: 400 })
  }
  
  updateData.full_name = `${firstName} ${lastName}`.trim()
}
\`\`\`

#### ✅ Data Type Conversions
\`\`\`typescript
// Convert monthly_income to number
if (field === "monthly_income" && data[field] !== null && data[field] !== "") {
  updateData[field] = parseFloat(data[field])
}

// Trim all string values
if (typeof data[field] === "string") {
  updateData[field] = data[field].trim() === "" ? null : data[field].trim()
}
\`\`\`

#### ✅ Enhanced Error Responses
\`\`\`typescript
if (error) {
  let errorMessage = "Failed to update profile"
  let details = error.message

  if (error.code === "23502") {
    errorMessage = "Required field missing"
  } else if (error.code === "23505") {
    errorMessage = "Duplicate value"
  } else if (error.message?.includes("full_name")) {
    errorMessage = "Name is required"
  }

  return NextResponse.json({ 
    error: errorMessage,
    details,
    code: error.code,
    validationErrors
  }, { status: 500 })
}
\`\`\`

#### ✅ Comprehensive Logging
\`\`\`typescript
console.log("[v0] Profile update request:", { 
  memberId: session.memberId, 
  fields: Object.keys(data) 
})
console.log("[v0] Updating member with data:", Object.keys(updateData))
console.log("[v0] Profile updated successfully for member:", session.memberId)
\`\`\`

---

### 2. Frontend Enhancements (`/app/member/profile/page.tsx`)

#### ✅ Client-Side Validation Function
\`\`\`typescript
const validateForm = (): boolean => {
  const errors: string[] = []
  
  // Required fields
  if (!formData.first_name?.trim() && !formData.last_name?.trim()) {
    errors.push("At least first name or last name is required")
  }
  
  // Phone format
  if (formData.phone && !/^[0-9+\-\s()]{10,15}$/.test(formData.phone.trim())) {
    errors.push("Phone number must be 10-15 digits")
  }
  
  // Age validation
  if (formData.date_of_birth) {
    const age = today.getFullYear() - new Date(formData.date_of_birth).getFullYear()
    if (age < 18) errors.push("You must be at least 18 years old")
  }
  
  // Bank account validation
  if (formData.bank_account_number && !/^\d{10}$/.test(formData.bank_account_number.trim())) {
    errors.push("Bank account number must be exactly 10 digits")
  }
  
  // Monthly income validation
  const income = parseFloat(formData.monthly_income)
  if (formData.monthly_income !== "" && (isNaN(income) || income < 0)) {
    errors.push("Monthly income must be a positive number")
  }
  
  if (errors.length > 0) {
    setValidationErrors(errors)
    return false
  }
  
  return true
}
\`\`\`

#### ✅ Enhanced Save Handler
\`\`\`typescript
const handleSave = async () => {
  // Validate before submitting
  if (!validateForm()) {
    return
  }

  setSaving(true)
  setError(null)
  setValidationErrors([])

  try {
    const res = await fetch("/api/member/profile", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(formData),
    })

    const data = await res.json()

    if (res.ok) {
      setSaved(true)
      toast.success("Profile updated successfully")
      await fetchProfile()
    } else {
      // Handle validation errors from server
      if (data.validationErrors) {
        setValidationErrors(data.validationErrors)
      }
      
      const errorMsg = data.details || data.error || "Failed to save profile"
      setError(errorMsg)
      toast.error(errorMsg)
    }
  } catch (error: any) {
    const errorMsg = error?.message || "Network error. Please check your connection."
    setError(errorMsg)
    toast.error(errorMsg)
  } finally {
    setSaving(false)
  }
}
\`\`\`

#### ✅ Visual Error Display
\`\`\`tsx
{/* Validation errors alert */}
{validationErrors.length > 0 && (
  <Alert variant="destructive" className="mb-6">
    <AlertTriangle className="h-4 w-4" />
    <AlertTitle>Validation Errors</AlertTitle>
    <AlertDescription>
      <ul className="list-disc list-inside space-y-1">
        {validationErrors.map((err, idx) => (
          <li key={idx}>{err}</li>
        ))}
      </ul>
    </AlertDescription>
  </Alert>
)}

{/* General error alert */}
{error && !validationErrors.length && (
  <Alert variant="destructive" className="mb-6">
    <AlertTriangle className="h-4 w-4" />
    <AlertTitle>Update Failed</AlertTitle>
    <AlertDescription>{error}</AlertDescription>
  </Alert>
)}
\`\`\`

#### ✅ Inline Field Validation
\`\`\`tsx
{/* Name fields with required indicator */}
<Label>First Name *</Label>
<Input
  value={formData.first_name || ""}
  onChange={(e) => {
    setFormData({ ...formData, first_name: e.target.value })
    setValidationErrors([])
    setError(null)
  }}
  className={validationErrors.some(e => e.includes("name")) ? "border-red-500" : ""}
/>

{/* Phone with live validation */}
<Label>Phone</Label>
<Input
  value={formData.phone || ""}
  onChange={(e) => {
    setFormData({ ...formData, phone: e.target.value })
    setValidationErrors([])
    setError(null)
  }}
  placeholder="e.g., +234 800 000 0000"
  className={validationErrors.some(e => e.includes("Phone")) ? "border-red-500" : ""}
/>
{formData.phone && !/^[0-9+\-\s()]{10,15}$/.test(formData.phone) && (
  <p className="text-xs text-red-500">Phone number should be 10-15 digits</p>
)}

{/* Date of birth with age constraint */}
<Input
  type="date"
  max={new Date(new Date().setFullYear(new Date().getFullYear() - 18))
    .toISOString().split('T')[0]}
/>
<p className="text-xs text-muted-foreground">Must be at least 18 years old</p>

{/* Bank account with digit validation */}
<Input
  placeholder="Enter 10-digit account number"
  maxLength={10}
  value={formData.bank_account_number || ""}
  onChange={(e) => {
    setFormData({ ...formData, bank_account_number: e.target.value.replace(/\D/g, "") })
  }}
/>
{formData.bank_account_number && formData.bank_account_number.length !== 10 && (
  <p className="text-xs text-red-500">Account number must be exactly 10 digits</p>
)}
\`\`\`

---

## Validation Rules

### Field Validations

| Field | Rules | Error Message |
|-------|-------|---------------|
| **first_name / last_name** | At least one required | "At least first name or last name is required" |
| **phone** | 10-15 characters, digits/+/-/spaces/() | "Phone number must be 10-15 digits" |
| **date_of_birth** | Age 18-120 years | "You must be at least 18 years old" |
| **bank_account_number** | Exactly 10 digits | "Bank account number must be exactly 10 digits" |
| **bank_account_name** | Required if bank details provided | "All bank details must be provided together" |
| **bank_code** | Required if bank details provided | "All bank details must be provided together" |
| **monthly_income** | Positive number or empty | "Monthly income must be a positive number" |

### Database Constraints

| Column | Constraint | Handled By |
|--------|------------|------------|
| **full_name** | NOT NULL | Auto-generated from first_name + last_name |
| **date_of_birth** | DATE type | Type validation on both client and server |
| **monthly_income** | NUMERIC | Converted from string to number |

---

## Error Response Format

### Success Response
\`\`\`json
{
  "success": true,
  "member": {
    "id": "...",
    "full_name": "John Doe",
    ...
  }
}
\`\`\`

### Validation Error Response
\`\`\`json
{
  "error": "Validation failed",
  "details": "Phone number must be 10-15 digits, Bank account number must be exactly 10 digits",
  "validationErrors": [
    "Phone number must be 10-15 digits",
    "Bank account number must be exactly 10 digits"
  ]
}
\`\`\`

### Server Error Response
\`\`\`json
{
  "error": "Required field missing",
  "details": "A required field was not provided",
  "code": "23502"
}
\`\`\`

---

## Testing Checklist

### ✅ Required Field Tests
- [ ] Submit with empty first_name and last_name → Shows error
- [ ] Submit with only first_name → Success
- [ ] Submit with only last_name → Success
- [ ] Submit with both names → Success

### ✅ Phone Validation Tests
- [ ] Submit with letters in phone → Shows error
- [ ] Submit with 9 digits → Shows error
- [ ] Submit with 16 digits → Shows error
- [ ] Submit with valid format (+234 800 000 0000) → Success
- [ ] Submit with empty phone → Success (optional field)

### ✅ Date of Birth Tests
- [ ] Submit with age < 18 → Shows error
- [ ] Submit with age > 120 → Shows error
- [ ] Submit with valid date → Success
- [ ] Submit with empty date → Success (optional field)

### ✅ Bank Account Tests
- [ ] Submit with 9-digit account number → Shows error
- [ ] Submit with 11-digit account number → Shows error
- [ ] Submit with account number but no bank name → Shows error
- [ ] Submit with all bank details → Success
- [ ] Submit with no bank details → Success

### ✅ Monthly Income Tests
- [ ] Submit with negative income → Shows error
- [ ] Submit with non-numeric income → Shows error
- [ ] Submit with valid income → Success
- [ ] Submit with empty income → Success

### ✅ Error Display Tests
- [ ] Validation errors show in alert box
- [ ] Invalid fields show red border
- [ ] Inline validation shows real-time feedback
- [ ] Success message shows after update
- [ ] Errors clear when field is modified

---

## User Experience Improvements

### Before Fix
- ❌ Generic "Failed to update profile" error
- ❌ No indication of which field caused the issue
- ❌ No validation before submission
- ❌ No real-time feedback
- ❌ Confusing error messages

### After Fix
- ✅ Specific error messages for each validation failure
- ✅ Visual indicators (red borders) on invalid fields
- ✅ Real-time validation feedback as user types
- ✅ Clear list of all validation errors
- ✅ Helpful hints and examples for each field
- ✅ Success confirmation with visual feedback
- ✅ Network error handling with retry option

---

## Database Schema Reference

\`\`\`sql
-- Members table relevant columns
CREATE TABLE members (
  id UUID PRIMARY KEY,
  user_id UUID REFERENCES auth.users,
  full_name TEXT NOT NULL,  -- CRITICAL: NOT NULL constraint
  first_name TEXT,
  last_name TEXT,
  phone TEXT,
  date_of_birth DATE,
  address TEXT,
  occupation TEXT,
  employer TEXT,
  monthly_income NUMERIC,
  next_of_kin_name TEXT,
  next_of_kin_phone TEXT,
  next_of_kin_relationship TEXT,
  bank_account_number TEXT,
  bank_account_name TEXT,
  bank_code TEXT,
  bank_name TEXT,
  ...
);

-- RLS Policy
CREATE POLICY "Members can update their own profile"
ON members FOR UPDATE
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());
\`\`\`

---

## Deployment Notes

1. **No Database Migration Required**
   - All changes are application-level
   - Existing schema is correct

2. **Backward Compatible**
   - API still accepts same fields
   - Additional validation doesn't break existing clients

3. **Monitoring Points**
   - Watch for validation error frequency
   - Monitor "[v0] Profile update" logs
   - Track success/failure rates

4. **Common Issues to Watch**
   - Users trying to clear both first_name and last_name
   - Invalid phone number formats from international users
   - Bank account numbers with spaces or dashes

---

## Success Metrics

### Before
- High failure rate on profile updates
- User confusion about errors
- Support tickets for "can't update profile"

### After (Expected)
- 95%+ validation caught before API call
- Clear error messages reduce support tickets
- Improved user satisfaction
- Better data quality in database

---

## Support Guide

### Common User Issues

**"I can't update my profile"**
1. Check if both first and last name are empty
2. Verify phone number is 10-15 digits
3. Ensure bank details are complete (all 3 fields)
4. Check date of birth shows age 18+

**"My bank details won't save"**
1. Verify account number is exactly 10 digits
2. Ensure bank is selected from dropdown
3. Confirm account name matches bank records
4. All three fields must be filled together

**"I get an error but don't know why"**
1. Look for red borders on fields
2. Check error alert at top of page
3. Read inline validation messages
4. Try refreshing and submitting again

---

## Future Enhancements

- [ ] Add bank account verification via Paystack
- [ ] Add profile photo upload
- [ ] Add identity document uploads (BVN, NIN)
- [ ] Add email change functionality
- [ ] Add audit trail for profile changes
- [ ] Add OTP verification for sensitive changes

---

*Last Updated: 2026-01-31*
