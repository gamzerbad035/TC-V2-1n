# Troubleshooting: organizations_subscription_plan_check Constraint Violation

## Problem Description

When creating a cooperative account (either via super_admin or self-registration), the system throws an error:
\`\`\`
violates check constraint "organizations_subscription_plan_check"
\`\`\`

This occurs because the `subscription_plan` value being inserted does not match the allowed values defined in the database CHECK constraint.

## System Subscription Configuration

| Plan Code | Name | Price (NGN) | Duration |
|-----------|------|-------------|----------|
| `trial` | Free Trial | N0 | 14 days |
| `monthly` | Monthly | N250,000 | 1 month |
| `3_months` | Quarterly | N750,000 | 3 months |
| `6_months` | Semi-Annual | N1,500,000 | 6 months |
| **`annual`** | **Annual (Primary)** | **N3,000,000** | **12 months** |
| `1_year` | 1 Year (Alias) | N3,000,000 | 12 months |

**Primary Plan**: The system uses `annual` at **N3,000,000/year** as the default subscription.

---

## QUICK FIX (Run This First)

Copy and paste this SQL into the **Supabase SQL Editor** to immediately fix the issue:

\`\`\`sql
-- IMMEDIATE FIX: Run this to resolve the constraint error
ALTER TABLE organizations DROP CONSTRAINT IF EXISTS organizations_subscription_plan_check;
ALTER TABLE organizations ADD CONSTRAINT organizations_subscription_plan_check 
CHECK (subscription_plan IS NULL OR subscription_plan IN ('trial', 'monthly', '3_months', '6_months', 'annual', '1_year'));

-- Also ensure subscription_status constraint is correct
ALTER TABLE organizations DROP CONSTRAINT IF EXISTS organizations_subscription_status_check;
ALTER TABLE organizations ADD CONSTRAINT organizations_subscription_status_check 
CHECK (subscription_status IN ('trial', 'active', 'expired', 'paused', 'suspended', 'pending_payment', 'cancelled'));

-- Verify the fix worked
SELECT conname, pg_get_constraintdef(oid) FROM pg_constraint 
WHERE conrelid = 'organizations'::regclass AND conname LIKE '%subscription%';
\`\`\`

After running this, retry creating the cooperative account.

---

## Root Cause Analysis

### 1. Code vs Database Mismatch

**Current Code Usage:**
- `/app/api/admin/create-cooperative/route.ts` inserts `subscription_plan: "annual"`
- `/app/api/cooperative/register/route.ts` inserts `subscription_plan: "annual"`

**Expected Constraint Values:**
The schema should allow: `'trial'`, `'monthly'`, `'3_months'`, `'6_months'`, `'annual'`, `'1_year'`

### 2. Possible Causes
1. Database schema was created with different allowed values
2. Schema migration was incomplete
3. Constraint was manually modified
4. Old schema version doesn't include `'annual'` as valid value

---

## Diagnostic Steps

### Step 1: Check Current Constraint Definition

Run this SQL in Supabase SQL Editor:

\`\`\`sql
-- View the exact constraint definition
SELECT 
    conname AS constraint_name,
    pg_get_constraintdef(oid) AS constraint_definition
FROM pg_constraint 
WHERE conname = 'organizations_subscription_plan_check';
\`\`\`

### Step 2: Check Current Data in Organizations Table

\`\`\`sql
-- Check existing subscription plans
SELECT DISTINCT subscription_plan, COUNT(*) 
FROM organizations 
GROUP BY subscription_plan;

-- Check table structure
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_name = 'organizations'
ORDER BY ordinal_position;
\`\`\`

### Step 3: List All Constraints on Organizations Table

\`\`\`sql
SELECT 
    conname AS constraint_name,
    contype AS constraint_type,
    pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE conrelid = 'organizations'::regclass;
\`\`\`

---

## Resolution Options

### Option A: Update the CHECK Constraint (Recommended)

This updates the constraint to include all necessary subscription plan values:

\`\`\`sql
-- Step 1: Drop the existing constraint
ALTER TABLE organizations 
DROP CONSTRAINT IF EXISTS organizations_subscription_plan_check;

-- Step 2: Add updated constraint with all valid values
ALTER TABLE organizations 
ADD CONSTRAINT organizations_subscription_plan_check 
CHECK (subscription_plan IN ('trial', 'monthly', '3_months', '6_months', 'annual', '1_year'));

-- Verify the change
SELECT 
    conname AS constraint_name,
    pg_get_constraintdef(oid) AS constraint_definition
FROM pg_constraint 
WHERE conname = 'organizations_subscription_plan_check';
\`\`\`

### Option B: Update Code to Match Existing Constraint

If the database constraint uses different values (e.g., `'1_year'` instead of `'annual'`), update the code:

**File: `/app/api/admin/create-cooperative/route.ts`**
\`\`\`typescript
// Change line ~85 from:
subscription_plan: "annual",
// To match what the constraint expects:
subscription_plan: "1_year",
\`\`\`

**File: `/app/api/cooperative/register/route.ts`**
\`\`\`typescript
// Change line ~76 from:
subscription_plan: "annual",
// To match what the constraint expects:
subscription_plan: "1_year",
\`\`\`

### Option C: Remove Constraint Temporarily (Emergency Fix)

Only use this if you need an immediate fix:

\`\`\`sql
-- Remove the constraint
ALTER TABLE organizations 
DROP CONSTRAINT IF EXISTS organizations_subscription_plan_check;

-- Insert your data, then re-add a proper constraint later
\`\`\`

---

## Complete Schema Fix Script

Run this comprehensive script to ensure all organizations table constraints are correct:

\`\`\`sql
-- =====================================================
-- COMPLETE ORGANIZATIONS TABLE CONSTRAINT FIX
-- =====================================================

BEGIN;

-- 1. Drop existing problematic constraints
ALTER TABLE organizations DROP CONSTRAINT IF EXISTS organizations_subscription_plan_check;
ALTER TABLE organizations DROP CONSTRAINT IF EXISTS organizations_subscription_status_check;
ALTER TABLE organizations DROP CONSTRAINT IF EXISTS organizations_status_check;

-- 2. Update any NULL subscription_plan values
UPDATE organizations 
SET subscription_plan = 'annual' 
WHERE subscription_plan IS NULL;

-- 3. Normalize existing data (convert any variations)
UPDATE organizations 
SET subscription_plan = CASE 
    WHEN subscription_plan = '1_year' THEN 'annual'
    WHEN subscription_plan = '1year' THEN 'annual'
    WHEN subscription_plan = 'yearly' THEN 'annual'
    WHEN subscription_plan = '12_months' THEN 'annual'
    WHEN subscription_plan = '3months' THEN '3_months'
    WHEN subscription_plan = '6months' THEN '6_months'
    ELSE subscription_plan
END
WHERE subscription_plan IS NOT NULL;

-- 4. Add correct constraints
ALTER TABLE organizations 
ADD CONSTRAINT organizations_subscription_plan_check 
CHECK (subscription_plan IS NULL OR subscription_plan IN ('trial', 'monthly', '3_months', '6_months', 'annual', '1_year'));

ALTER TABLE organizations 
ADD CONSTRAINT organizations_subscription_status_check 
CHECK (subscription_status IN ('trial', 'active', 'expired', 'paused', 'suspended', 'pending_payment', 'cancelled'));

ALTER TABLE organizations 
ADD CONSTRAINT organizations_status_check 
CHECK (status IN ('pending', 'active', 'paused', 'suspended', 'rejected'));

COMMIT;

-- 5. Verify constraints are correct
SELECT 
    conname AS constraint_name,
    pg_get_constraintdef(oid) AS constraint_definition
FROM pg_constraint
WHERE conrelid = 'organizations'::regclass
AND contype = 'c';
\`\`\`

---

## Adding Super Admin Users

### Manually Insert Super Admin

To add a super_admin with a specific user ID:

\`\`\`sql
-- First, ensure the user exists in auth.users
-- (user must sign up first or be created via Supabase Auth Admin API)

-- Then insert into super_admins table
INSERT INTO super_admins (
    id,
    user_id,
    full_name,
    email,
    role,
    status,
    created_at,
    updated_at
) VALUES (
    gen_random_uuid(),                    -- Auto-generate ID
    'YOUR_USER_UUID_HERE',                -- The auth.users id
    'Admin Name',                         -- Full name
    'admin@example.com',                  -- Email
    'super_admin',                        -- Role
    'active',                             -- Status
    NOW(),                                -- Created timestamp
    NOW()                                 -- Updated timestamp
);

-- Verify insertion
SELECT * FROM super_admins WHERE email = 'admin@example.com';
\`\`\`

### Create Super Admin with Proper Authentication

\`\`\`sql
-- Complete super admin setup with all necessary records

-- Step 1: Create auth user (do this via Supabase Dashboard or Admin API)
-- The user_id will be returned after creating the auth user

-- Step 2: Insert super_admin record
INSERT INTO super_admins (
    id,
    user_id,
    full_name,
    email,
    phone,
    role,
    permissions,
    status,
    created_at
) VALUES (
    gen_random_uuid(),
    '550e8400-e29b-41d4-a716-446655440000',  -- Replace with actual user_id
    'System Administrator',
    'superadmin@trustcoop.com',
    '+2348012345678',
    'super_admin',
    '{"all": true}'::jsonb,
    'active',
    NOW()
)
ON CONFLICT (user_id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    status = 'active',
    updated_at = NOW();
\`\`\`

---

## Super Admins Table Schema

Ensure the super_admins table exists with proper structure:

\`\`\`sql
-- Create super_admins table if it doesn't exist
CREATE TABLE IF NOT EXISTS super_admins (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    phone TEXT,
    role TEXT DEFAULT 'super_admin' CHECK (role IN ('super_admin', 'admin', 'support')),
    permissions JSONB DEFAULT '{"all": true}'::jsonb,
    status TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended')),
    last_login TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_super_admins_user_id ON super_admins(user_id);
CREATE INDEX IF NOT EXISTS idx_super_admins_email ON super_admins(email);
CREATE INDEX IF NOT EXISTS idx_super_admins_status ON super_admins(status);

-- Enable RLS
ALTER TABLE super_admins ENABLE ROW LEVEL SECURITY;

-- Policy: Super admins can read their own record
CREATE POLICY "Super admins can view own record" ON super_admins
    FOR SELECT USING (auth.uid() = user_id);

-- Policy: Super admins can manage all records (for user management)
CREATE POLICY "Super admins full access" ON super_admins
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM super_admins 
            WHERE user_id = auth.uid() 
            AND status = 'active'
        )
    );
\`\`\`

---

## Verification Checklist

After applying fixes, verify:

- [ ] Constraint is updated correctly
- [ ] Super admin record exists
- [ ] Can create new cooperative via super_admin dashboard
- [ ] Can register new cooperative via self-registration
- [ ] Subscription plan is correctly saved

### Test Query

\`\`\`sql
-- Test that 'annual' is now accepted
INSERT INTO organizations (
    cooperative_id,
    name,
    slug,
    email,
    subscription_plan,
    subscription_status,
    status
) VALUES (
    'TEST' || FLOOR(RANDOM() * 100000)::TEXT,
    'Test Cooperative',
    'test-coop-' || FLOOR(RANDOM() * 1000)::TEXT,
    'test' || FLOOR(RANDOM() * 1000)::TEXT || '@example.com',
    'annual',          -- This should now work
    'pending_payment',
    'pending'
);

-- Clean up test data
DELETE FROM organizations WHERE name = 'Test Cooperative';
\`\`\`

---

## Prevention Measures

1. **Align Code and Schema**: Ensure TypeScript types match database constraints
2. **Use Enums**: Consider using PostgreSQL ENUM types for strict values
3. **Add Validation**: Add frontend and API validation before database insert
4. **Migration Scripts**: Always test migration scripts in staging first

---

## Related Files

- `/app/api/admin/create-cooperative/route.ts` - Super admin cooperative creation
- `/app/api/cooperative/register/route.ts` - Self-registration
- `/docs/sql/002_complete_improved_schema.sql` - Complete database schema
- `/docs/sql/004_subscription_system_fix.sql` - **Comprehensive subscription fix script**
- `/lib/utils/subscription.ts` - Subscription utility functions with N3,000,000 pricing
- `/lib/types.ts` - TypeScript type definitions
- `/app/auth/cooperative/subscription/page.tsx` - Subscription management UI

---

## Complete Setup Script Reference

For a complete fix including subscription plans table, super_admins setup, and all related tables, run the comprehensive script at:

\`\`\`
/docs/sql/004_subscription_system_fix.sql
\`\`\`

This script includes:
1. Constraint fixes for subscription_plan and subscription_status
2. Creation of `subscription_plans` table with N3,000,000 annual plan
3. Creation of `subscription_payments` table for payment tracking
4. Creation of `super_admins` table with proper permissions
5. Creation of `organization_admins` and `cooperative_users` tables
6. Helper functions for subscription management
7. Row Level Security (RLS) policies
8. Verification queries
