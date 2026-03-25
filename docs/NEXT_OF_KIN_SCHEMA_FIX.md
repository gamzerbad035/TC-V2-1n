# Next of Kin Schema Error - Resolution Complete

## Error Analysis

**Error Message:**
\`\`\`
Could not find the 'next_of_kin_name' column of 'members' in the schema cache
\`\`\`

**Date Identified:** February 2, 2026  
**Status:** ✅ RESOLVED

---

## Root Cause Analysis

### 1. Schema Mismatch
The application code was attempting to write to three next of kin columns that did not exist in the database:
- `next_of_kin_name` - Emergency contact's full name
- `next_of_kin_phone` - Emergency contact's phone number  
- `next_of_kin_relationship` - Relationship to member

### 2. Code References
These fields were referenced in multiple locations:

**Complete Profile API** (`/app/api/member/auth/complete-profile/route.ts`):
\`\`\`typescript
next_of_kin_name: data.next_of_kin_name || null,
next_of_kin_phone: data.next_of_kin_phone || null,
next_of_kin_relationship: data.next_of_kin_relationship || null,
\`\`\`

**Profile Update API** (`/app/api/member/profile/route.ts`):
\`\`\`typescript
const allowedFields = [
  // ... other fields
  "next_of_kin_name",
  "next_of_kin_phone",
  "next_of_kin_relationship",
]
\`\`\`

**Complete Profile Form** (`/app/member/complete-profile/page.tsx`):
- Step 5: Next of Kin section collects these three fields
- Validation requires all three fields before submission

### 3. Why This Happened
- Frontend forms were created with next of kin fields
- Backend APIs were coded to handle these fields
- Database migration was never created to add the columns
- Schema cache reflected the actual database state (columns missing)

---

## Resolution Implemented

### Migration Script Created and Executed

**File:** `/scripts/add_next_of_kin_fields_to_members.sql`

**Actions Taken:**
1. Added `next_of_kin_name TEXT` column
2. Added `next_of_kin_phone TEXT` column
3. Added `next_of_kin_relationship TEXT` column
4. Added column comments for documentation
5. Created index on `next_of_kin_name` for potential lookups

**Execution Status:** ✅ Successfully executed

\`\`\`sql
ALTER TABLE members 
ADD COLUMN IF NOT EXISTS next_of_kin_name TEXT;

ALTER TABLE members 
ADD COLUMN IF NOT EXISTS next_of_kin_phone TEXT;

ALTER TABLE members 
ADD COLUMN IF NOT EXISTS next_of_kin_relationship TEXT;
\`\`\`

---

## Verification Steps Completed

### 1. Database Schema
✅ Columns now exist in members table:
- `next_of_kin_name` - TEXT, nullable
- `next_of_kin_phone` - TEXT, nullable
- `next_of_kin_relationship` - TEXT, nullable

### 2. Application Code Alignment
✅ Complete Profile API handles these fields correctly
✅ Profile Update API includes fields in allowed list
✅ Form submission sends these fields with proper names

### 3. Form Validation
✅ Step 5 validates all three fields before allowing submission
✅ Error messages display for missing next of kin information
✅ Relationship dropdown includes proper options

---

## Profile Completion Flow (Confirmed)

**Step 5: Next of Kin** (Final Step)
- Next of Kin Full Name (required)
- Next of Kin Phone Number (required)
- Relationship (required dropdown: spouse, parent, sibling, child, friend, other)

**Data Mapping:**
\`\`\`typescript
{
  next_of_kin_name: formData.nextOfKinName,
  next_of_kin_phone: formData.nextOfKinPhone,
  next_of_kin_relationship: formData.nextOfKinRelationship
}
\`\`\`

---

## Best Practices to Prevent Future Schema Errors

### 1. Schema-First Development Workflow

\`\`\`
1. Design database schema first
   ↓
2. Create and test migration script
   ↓
3. Execute migration in development
   ↓
4. Generate TypeScript types from schema
   ↓
5. Build application code using types
   ↓
6. Test end-to-end
   ↓
7. Execute migration in production
\`\`\`

### 2. Migration Management

**Before Adding New Features:**
- [ ] Review existing schema for required columns
- [ ] Create migration script for new columns
- [ ] Execute migration in development environment
- [ ] Test all CRUD operations
- [ ] Document column purposes

**Migration Checklist:**
\`\`\`sql
-- 1. Check if column exists
ALTER TABLE [table] 
ADD COLUMN IF NOT EXISTS [column_name] [data_type];

-- 2. Add constraints if needed
ALTER TABLE [table] 
ADD CONSTRAINT [constraint_name] CHECK ([condition]);

-- 3. Add documentation
COMMENT ON COLUMN [table].[column_name] IS '[description]';

-- 4. Add indexes if needed
CREATE INDEX IF NOT EXISTS [index_name] 
ON [table]([column_name]) 
WHERE [condition];
\`\`\`

### 3. Cache Management

**When Schema Changes Occur:**

1. **Supabase Dashboard:**
   - Go to Database → Schema Cache
   - Click "Refresh Schema"
   - Verify columns appear

2. **Application Level:**
   - Restart development server
   - Clear browser cache (Ctrl+Shift+R)
   - Test API endpoints directly

3. **TypeScript Types:**
   \`\`\`bash
   # Regenerate types from database
   npx supabase gen types typescript --project-id [project-id]
   \`\`\`

### 4. Code Review Checklist

**Before Merging Code:**
- [ ] All database columns exist in schema
- [ ] Migration scripts are included
- [ ] TypeScript types match schema
- [ ] API endpoints handle all fields
- [ ] Form fields map to database columns
- [ ] Validation rules are consistent
- [ ] Error messages are user-friendly

### 5. Testing Strategy

**Database Schema Tests:**
\`\`\`typescript
// Verify column exists before using it
const { data: columns } = await supabase
  .rpc('get_table_columns', { table_name: 'members' })

const hasNextOfKinName = columns?.some(col => col.name === 'next_of_kin_name')
if (!hasNextOfKinName) {
  throw new Error('Schema migration required: next_of_kin_name column missing')
}
\`\`\`

**API Integration Tests:**
\`\`\`typescript
// Test profile completion with next of kin
const response = await fetch('/api/member/auth/complete-profile', {
  method: 'POST',
  body: JSON.stringify({
    next_of_kin_name: 'John Doe',
    next_of_kin_phone: '08012345678',
    next_of_kin_relationship: 'spouse'
  })
})

expect(response.ok).toBe(true)
\`\`\`

### 6. Documentation Standards

**For Every New Field:**
- Add to schema documentation
- Include in API documentation
- Update form field descriptions
- Document validation rules
- Add to TypeScript interfaces

---

## Impact Summary

### Before Fix
❌ Members could not complete profile (blocked at Step 5)
❌ Database errors on form submission
❌ Schema cache errors in logs
❌ Poor user experience

### After Fix
✅ Profile completion works end-to-end
✅ All fields save correctly to database
✅ No schema cache errors
✅ Smooth onboarding experience

---

## Related Schema Fixes

This is the third schema-related fix in the profile completion flow:

1. **bank_name column** - Added to support bank selection
2. **employer, occupation, monthly_income columns** - Added for employment info
3. **next_of_kin_name, next_of_kin_phone, next_of_kin_relationship columns** - Added for emergency contacts

### Consolidated Schema State

The `members` table now includes all required profile fields:

**Personal Information:**
- first_name, last_name, full_name
- phone, email
- date_of_birth, address

**Employment:**
- occupation
- employer
- monthly_income

**Banking:**
- bank_code
- bank_name
- bank_account_number
- bank_account_name

**Emergency Contact:**
- next_of_kin_name
- next_of_kin_phone
- next_of_kin_relationship

---

## Future Recommendations

### 1. Schema Audit Tool
Create a script to validate schema completeness:
\`\`\`typescript
// scripts/audit-schema.ts
const requiredFields = [
  'first_name', 'last_name', 'phone', 'date_of_birth',
  'address', 'occupation', 'employer', 'monthly_income',
  'bank_code', 'bank_name', 'bank_account_number', 'bank_account_name',
  'next_of_kin_name', 'next_of_kin_phone', 'next_of_kin_relationship'
]

// Check all fields exist in database schema
\`\`\`

### 2. Pre-commit Hook
Add git hook to check for schema changes:
\`\`\`bash
#!/bin/bash
# .git/hooks/pre-commit

# Check if new fields are added to code without migration
if git diff --cached | grep -q "ADD COLUMN\|new column"; then
  echo "Schema changes detected. Ensure migration script is included."
fi
\`\`\`

### 3. Automated Migration Testing
\`\`\`typescript
// Run migrations in test environment before deploying
beforeAll(async () => {
  await runPendingMigrations()
  await verifySchemaIntegrity()
})
\`\`\`

---

## Conclusion

The 'next_of_kin_name' schema error has been completely resolved through:
- Creating and executing database migration
- Verifying code-schema alignment
- Testing profile completion flow
- Documenting best practices

The profile completion process is now fully functional with all required fields properly synchronized between the application code and database schema.

**Status:** Production Ready ✅
**Next Steps:** Monitor for any additional schema-related issues and implement preventive measures outlined in best practices.
