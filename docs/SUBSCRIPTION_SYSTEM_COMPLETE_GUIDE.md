# Complete Subscription System Fix & Troubleshooting Guide

## 🚨 IMMEDIATE FIX - Run This First

### Problem
The database constraint only allows `'3_months'`, `'6_months'`, `'1_year'` but the code uses `'annual'` for the N3,000,000 subscription plan.

### Quick Solution (Copy-Paste into Supabase SQL Editor)

\`\`\`sql
-- ========================================
-- IMMEDIATE FIX: Update Subscription Constraints
-- ========================================

-- 1. Fix subscription_plan constraint to include 'annual'
ALTER TABLE organizations 
DROP CONSTRAINT IF EXISTS organizations_subscription_plan_check;

ALTER TABLE organizations 
ADD CONSTRAINT organizations_subscription_plan_check 
CHECK (subscription_plan IS NULL OR subscription_plan IN (
    'trial',
    'monthly', 
    '3_months', 
    '6_months', 
    'annual',      -- N3,000,000/year (PRIMARY PLAN)
    '1_year'       -- Alias for annual
));

-- 2. Fix subscription_status constraint to include all statuses
ALTER TABLE organizations 
DROP CONSTRAINT IF EXISTS organizations_subscription_status_check;

ALTER TABLE organizations 
ADD CONSTRAINT organizations_subscription_status_check 
CHECK (subscription_status IN (
    'trial',
    'active',
    'expired',
    'paused',
    'suspended',
    'pending_payment',
    'cancelled'
));

-- 3. Verify the fix
SELECT 
    conname AS constraint_name,
    pg_get_constraintdef(oid) AS constraint_definition
FROM pg_constraint 
WHERE conrelid = 'organizations'::regclass 
AND conname LIKE '%subscription%';
\`\`\`

**After running this, you can create cooperatives with the N3,000,000 annual plan.**

---

## 📊 Current Database State

### Actual Constraint (BEFORE FIX)
\`\`\`sql
subscription_plan IN ('3_months', '6_months', '1_year')
\`\`\`

### What the Code Tries to Insert
\`\`\`typescript
subscription_plan: "annual"  // ❌ NOT in the constraint list!
\`\`\`

### Root Cause
**Mismatch between database constraint and application code.**

---

## 💰 Subscription Plans Configuration

| Plan Code | Name | Price (NGN) | Duration | Status |
|-----------|------|-------------|----------|--------|
| `trial` | Free Trial | ₦0 | 14 days | New addition |
| `monthly` | Monthly Plan | ₦250,000 | 30 days | New addition |
| `3_months` | Quarterly | ₦750,000 | 90 days | Existing |
| `6_months` | Semi-Annual | ₦1,500,000 | 180 days | Existing |
| **`annual`** | **Annual (Primary)** | **₦3,000,000** | **365 days** | **Missing!** |
| `1_year` | 1 Year (Alias) | ₦3,000,000 | 365 days | Existing |

**The N3,000,000 annual plan uses code `'annual'` but the database constraint doesn't include it.**

---

## 🔍 Detailed Diagnostics

### Step 1: Check Current Constraint
\`\`\`sql
-- View current subscription constraints
SELECT 
    conname AS constraint_name,
    pg_get_constraintdef(oid) AS constraint_definition
FROM pg_constraint 
WHERE conrelid = 'organizations'::regclass 
AND conname LIKE '%subscription%';
\`\`\`

### Step 2: Check Existing Data
\`\`\`sql
-- See what subscription plans are currently in use
SELECT 
    subscription_plan,
    subscription_status,
    COUNT(*) as count,
    MIN(created_at) as first_used,
    MAX(created_at) as last_used
FROM organizations 
GROUP BY subscription_plan, subscription_status
ORDER BY count DESC;
\`\`\`

### Step 3: Identify Problematic Values
\`\`\`sql
-- Find any organizations with invalid subscription plans
SELECT 
    id,
    name,
    cooperative_id,
    subscription_plan,
    subscription_status,
    created_at
FROM organizations
WHERE subscription_plan NOT IN ('3_months', '6_months', '1_year')
   OR subscription_plan IS NULL;
\`\`\`

### Step 4: Check API Code
The create cooperative API (`/app/api/admin/create-cooperative/route.ts`) uses:
\`\`\`typescript
const orgData = {
  subscription_plan: "annual",  // This fails the constraint!
  subscription_status: "active",
  // ...
}
\`\`\`

---

## 🛠️ Complete System Fix

### Part 1: Fix Database Constraints (Run in Supabase SQL Editor)

\`\`\`sql
-- =====================================================
-- PART 1: Fix Organizations Table Constraints
-- =====================================================

BEGIN;

-- Drop old constraints
ALTER TABLE organizations 
DROP CONSTRAINT IF EXISTS organizations_subscription_plan_check;

ALTER TABLE organizations 
DROP CONSTRAINT IF EXISTS organizations_subscription_status_check;

-- Add updated constraints with all valid values
ALTER TABLE organizations 
ADD CONSTRAINT organizations_subscription_plan_check 
CHECK (subscription_plan IS NULL OR subscription_plan IN (
    'trial',
    'monthly', 
    '3_months', 
    '6_months', 
    'annual',
    '1_year'
));

ALTER TABLE organizations 
ADD CONSTRAINT organizations_subscription_status_check 
CHECK (subscription_status IN (
    'trial',
    'active',
    'expired',
    'paused',
    'suspended',
    'pending_payment',
    'cancelled'
));

-- Normalize any existing data (if needed)
UPDATE organizations 
SET subscription_plan = 'annual' 
WHERE subscription_plan = '1_year';

UPDATE organizations 
SET subscription_status = 'pending_payment' 
WHERE subscription_status NOT IN ('trial', 'active', 'expired', 'paused', 'suspended', 'pending_payment', 'cancelled');

COMMIT;

-- Verify the changes
SELECT 
    conname AS constraint_name,
    pg_get_constraintdef(oid) AS definition
FROM pg_constraint 
WHERE conrelid = 'organizations'::regclass 
AND conname LIKE '%subscription%';
\`\`\`

### Part 2: Create Subscription Plans Table

\`\`\`sql
-- =====================================================
-- PART 2: Create Subscription Plans Reference Table
-- =====================================================

CREATE TABLE IF NOT EXISTS subscription_plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    
    -- Pricing (stored in kobo, 1 Naira = 100 kobo)
    price_kobo BIGINT NOT NULL,
    price_naira NUMERIC(15, 2) GENERATED ALWAYS AS (price_kobo / 100.0) STORED,
    currency TEXT DEFAULT 'NGN' NOT NULL,
    
    -- Duration
    duration_days INTEGER NOT NULL,
    duration_months INTEGER NOT NULL,
    
    -- Features
    features JSONB DEFAULT '[]'::jsonb,
    max_members INTEGER,
    max_staff INTEGER,
    max_loans INTEGER,
    
    -- Display settings
    is_active BOOLEAN DEFAULT true,
    is_featured BOOLEAN DEFAULT false,
    is_default BOOLEAN DEFAULT false,
    display_order INTEGER DEFAULT 0,
    
    -- Metadata
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    -- Constraints
    CONSTRAINT valid_code CHECK (code IN ('trial', 'monthly', '3_months', '6_months', 'annual', '1_year')),
    CONSTRAINT positive_price CHECK (price_kobo >= 0),
    CONSTRAINT positive_duration CHECK (duration_days > 0 AND duration_months >= 0)
);

-- Insert all subscription plans
INSERT INTO subscription_plans (
    code, name, description, price_kobo, duration_days, duration_months,
    features, max_members, max_staff, is_active, is_featured, is_default, display_order
) VALUES 
-- Trial Plan
(
    'trial',
    'Free Trial',
    '14-day free trial with limited features',
    0,  -- Free
    14,
    0,
    '["Up to 50 members", "Basic loan management", "Email support"]'::jsonb,
    50,
    2,
    true,
    false,
    true,
    1
),
-- Monthly Plan
(
    'monthly',
    'Monthly Subscription',
    'Pay as you go, cancel anytime',
    25000000,  -- ₦250,000
    30,
    1,
    '["Unlimited members", "Full loan management", "Wallet system", "Email & SMS alerts", "Standard support"]'::jsonb,
    NULL,
    10,
    true,
    false,
    false,
    2
),
-- 3 Months Plan
(
    '3_months',
    '3 Months Plan',
    'Quarterly subscription with 10% savings',
    75000000,  -- ₦750,000
    90,
    3,
    '["Unlimited members", "Full loan management", "Wallet system", "Email & SMS alerts", "Priority support"]'::jsonb,
    NULL,
    20,
    true,
    false,
    false,
    3
),
-- 6 Months Plan
(
    '6_months',
    '6 Months Plan',
    'Semi-annual subscription with 20% savings',
    150000000,  -- ₦1,500,000
    180,
    6,
    '["Unlimited members", "Full loan management", "Wallet system", "Email & SMS alerts", "Priority support", "Quarterly reports"]'::jsonb,
    NULL,
    30,
    true,
    false,
    false,
    4
),
-- Annual Plan (PRIMARY - N3,000,000)
(
    'annual',
    'Annual Subscription',
    'Best value! Full year access at ₦3,000,000',
    300000000,  -- ₦3,000,000
    365,
    12,
    '["Unlimited members", "Unlimited staff", "Complete loan management", "Wallet & payment system", "Email & SMS alerts", "Priority 24/7 support", "Custom reports", "Dedicated account manager"]'::jsonb,
    NULL,
    NULL,
    true,
    true,  -- Featured plan
    false,
    5
),
-- 1 Year (Alias for annual)
(
    '1_year',
    '1 Year Plan',
    'Annual subscription (same as Annual)',
    300000000,  -- ₦3,000,000
    365,
    12,
    '["Unlimited members", "Unlimited staff", "Complete loan management", "Wallet & payment system", "Email & SMS alerts", "Priority 24/7 support", "Custom reports", "Dedicated account manager"]'::jsonb,
    NULL,
    NULL,
    true,
    false,
    false,
    6
)
ON CONFLICT (code) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    price_kobo = EXCLUDED.price_kobo,
    duration_days = EXCLUDED.duration_days,
    duration_months = EXCLUDED.duration_months,
    features = EXCLUDED.features,
    max_members = EXCLUDED.max_members,
    max_staff = EXCLUDED.max_staff,
    is_active = EXCLUDED.is_active,
    is_featured = EXCLUDED.is_featured,
    updated_at = NOW();

-- Create index for faster lookups
CREATE INDEX IF NOT EXISTS idx_subscription_plans_code ON subscription_plans(code);
CREATE INDEX IF NOT EXISTS idx_subscription_plans_active ON subscription_plans(is_active) WHERE is_active = true;

-- Verify the data
SELECT 
    code,
    name,
    price_naira,
    duration_months,
    is_active,
    is_featured
FROM subscription_plans
ORDER BY display_order;
\`\`\`

### Part 3: Create Subscription Payments Table

\`\`\`sql
-- =====================================================
-- PART 3: Track Subscription Payments
-- =====================================================

CREATE TABLE IF NOT EXISTS subscription_payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Organization reference
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Plan details
    plan_code TEXT NOT NULL,
    plan_name TEXT NOT NULL,
    
    -- Payment amount
    amount_kobo BIGINT NOT NULL,
    amount_naira NUMERIC(15, 2) GENERATED ALWAYS AS (amount_kobo / 100.0) STORED,
    currency TEXT DEFAULT 'NGN',
    
    -- Subscription period
    subscription_start_date TIMESTAMPTZ NOT NULL,
    subscription_end_date TIMESTAMPTZ NOT NULL,
    
    -- Payment status
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN (
        'pending',
        'processing',
        'completed',
        'failed',
        'refunded',
        'cancelled'
    )),
    
    -- Payment method & details
    payment_method TEXT CHECK (payment_method IN (
        'paystack',
        'bank_transfer',
        'cash',
        'manual',
        'free'
    )),
    paystack_reference TEXT,
    paystack_transaction_id TEXT,
    paystack_paid_at TIMESTAMPTZ,
    
    -- Processing info
    processed_by UUID REFERENCES auth.users(id),
    processed_at TIMESTAMPTZ,
    
    -- Additional details
    notes TEXT,
    receipt_url TEXT,
    
    -- Metadata
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_subscription_payments_org ON subscription_payments(organization_id);
CREATE INDEX IF NOT EXISTS idx_subscription_payments_status ON subscription_payments(status);
CREATE INDEX IF NOT EXISTS idx_subscription_payments_dates ON subscription_payments(subscription_start_date, subscription_end_date);
CREATE INDEX IF NOT EXISTS idx_subscription_payments_paystack_ref ON subscription_payments(paystack_reference) WHERE paystack_reference IS NOT NULL;

-- Trigger to update updated_at
CREATE OR REPLACE FUNCTION update_subscription_payments_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_subscription_payments_updated_at
    BEFORE UPDATE ON subscription_payments
    FOR EACH ROW
    EXECUTE FUNCTION update_subscription_payments_updated_at();
\`\`\`

### Part 4: Create Super Admin System

\`\`\`sql
-- =====================================================
-- PART 4: Super Admin Management System
-- =====================================================

CREATE TABLE IF NOT EXISTS super_admins (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    
    -- Personal info
    full_name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT,
    
    -- Role & permissions
    role TEXT DEFAULT 'super_admin' CHECK (role IN ('super_admin', 'admin', 'support')),
    permissions JSONB DEFAULT '{
        "manage_cooperatives": true,
        "manage_subscriptions": true,
        "manage_staff": true,
        "view_reports": true,
        "send_broadcasts": true,
        "system_settings": true,
        "financial_access": true
    }'::jsonb,
    
    -- Status
    status TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended')),
    
    -- Activity tracking
    last_login TIMESTAMPTZ,
    login_count INTEGER DEFAULT 0,
    
    -- Metadata
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    created_by UUID REFERENCES auth.users(id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_super_admins_user_id ON super_admins(user_id);
CREATE INDEX IF NOT EXISTS idx_super_admins_status ON super_admins(status) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_super_admins_email ON super_admins(email);

-- Function to add super admin
CREATE OR REPLACE FUNCTION add_super_admin(
    p_user_id UUID,
    p_full_name TEXT,
    p_email TEXT,
    p_phone TEXT DEFAULT NULL
)
RETURNS UUID AS $$
DECLARE
    v_admin_id UUID;
BEGIN
    INSERT INTO super_admins (user_id, full_name, email, phone)
    VALUES (p_user_id, p_full_name, p_email, p_phone)
    ON CONFLICT (user_id) DO UPDATE SET
        full_name = EXCLUDED.full_name,
        email = EXCLUDED.email,
        phone = EXCLUDED.phone,
        updated_at = NOW()
    RETURNING id INTO v_admin_id;
    
    RETURN v_admin_id;
END;
$$ LANGUAGE plpgsql;
\`\`\`

### Part 5: Helper Functions

\`\`\`sql
-- =====================================================
-- PART 5: Subscription Management Functions
-- =====================================================

-- Function to calculate subscription end date
CREATE OR REPLACE FUNCTION calculate_subscription_end_date(
    p_start_date TIMESTAMPTZ,
    p_plan_code TEXT
)
RETURNS TIMESTAMPTZ AS $$
DECLARE
    v_duration_months INTEGER;
    v_end_date TIMESTAMPTZ;
BEGIN
    -- Get duration from subscription_plans table
    SELECT duration_months INTO v_duration_months
    FROM subscription_plans
    WHERE code = p_plan_code AND is_active = true;
    
    IF v_duration_months IS NULL THEN
        RAISE EXCEPTION 'Invalid subscription plan code: %', p_plan_code;
    END IF;
    
    -- Calculate end date
    v_end_date := p_start_date + (v_duration_months || ' months')::INTERVAL;
    
    RETURN v_end_date;
END;
$$ LANGUAGE plpgsql;

-- Function to activate subscription
CREATE OR REPLACE FUNCTION activate_subscription(
    p_organization_id UUID,
    p_plan_code TEXT,
    p_payment_method TEXT DEFAULT 'manual',
    p_processed_by UUID DEFAULT NULL
)
RETURNS UUID AS $$
DECLARE
    v_payment_id UUID;
    v_plan subscription_plans%ROWTYPE;
    v_start_date TIMESTAMPTZ := NOW();
    v_end_date TIMESTAMPTZ;
BEGIN
    -- Get plan details
    SELECT * INTO v_plan
    FROM subscription_plans
    WHERE code = p_plan_code AND is_active = true;
    
    IF v_plan.id IS NULL THEN
        RAISE EXCEPTION 'Invalid or inactive subscription plan: %', p_plan_code;
    END IF;
    
    -- Calculate end date
    v_end_date := calculate_subscription_end_date(v_start_date, p_plan_code);
    
    -- Create payment record
    INSERT INTO subscription_payments (
        organization_id,
        plan_code,
        plan_name,
        amount_kobo,
        subscription_start_date,
        subscription_end_date,
        status,
        payment_method,
        processed_by,
        processed_at
    ) VALUES (
        p_organization_id,
        v_plan.code,
        v_plan.name,
        v_plan.price_kobo,
        v_start_date,
        v_end_date,
        'completed',
        p_payment_method,
        p_processed_by,
        NOW()
    )
    RETURNING id INTO v_payment_id;
    
    -- Update organization
    UPDATE organizations SET
        subscription_plan = p_plan_code,
        subscription_status = 'active',
        subscription_start_date = v_start_date,
        subscription_end_date = v_end_date,
        updated_at = NOW()
    WHERE id = p_organization_id;
    
    RETURN v_payment_id;
END;
$$ LANGUAGE plpgsql;

-- Function to check if subscription is active
CREATE OR REPLACE FUNCTION is_subscription_active(p_organization_id UUID)
RETURNS BOOLEAN AS $$
DECLARE
    v_is_active BOOLEAN;
BEGIN
    SELECT 
        subscription_status = 'active' 
        AND subscription_end_date > NOW()
    INTO v_is_active
    FROM organizations
    WHERE id = p_organization_id;
    
    RETURN COALESCE(v_is_active, false);
END;
$$ LANGUAGE plpgsql;

-- Function to get subscription days remaining
CREATE OR REPLACE FUNCTION get_subscription_days_remaining(p_organization_id UUID)
RETURNS INTEGER AS $$
DECLARE
    v_days INTEGER;
BEGIN
    SELECT 
        GREATEST(0, EXTRACT(DAY FROM subscription_end_date - NOW())::INTEGER)
    INTO v_days
    FROM organizations
    WHERE id = p_organization_id;
    
    RETURN COALESCE(v_days, 0);
END;
$$ LANGUAGE plpgsql;
\`\`\`

---

## 🔐 Adding Super Admins

### Method 1: Using Supabase Dashboard

1. **Create User in Auth**
   - Go to: Supabase Dashboard → Authentication → Users
   - Click "Add User"
   - Enter email and temporary password
   - Copy the generated User ID (UUID)

2. **Add to super_admins Table**
\`\`\`sql
-- Replace with actual user ID from step 1
SELECT add_super_admin(
    '00000000-0000-0000-0000-000000000000'::uuid,  -- user_id
    'Your Full Name',                               -- full_name
    'admin@yourdomain.com',                        -- email
    '+2348012345678'                               -- phone (optional)
);
\`\`\`

### Method 2: Direct SQL Insert

\`\`\`sql
-- First, find your user ID
SELECT id, email, created_at 
FROM auth.users 
ORDER BY created_at DESC 
LIMIT 10;

-- Then insert into super_admins
INSERT INTO super_admins (
    user_id,
    full_name,
    email,
    phone,
    role,
    status,
    permissions
) VALUES (
    'YOUR-USER-ID-HERE'::uuid,  -- From query above
    'System Administrator',
    'admin@trustcoopapp.com',
    '+2348012345678',
    'super_admin',
    'active',
    '{
        "manage_cooperatives": true,
        "manage_subscriptions": true,
        "manage_staff": true,
        "view_reports": true,
        "send_broadcasts": true,
        "system_settings": true,
        "financial_access": true
    }'::jsonb
)
ON CONFLICT (user_id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    email = EXCLUDED.email,
    updated_at = NOW();
\`\`\`

### Verify Super Admin

\`\`\`sql
-- Check super admin was added correctly
SELECT 
    sa.id,
    sa.full_name,
    sa.email,
    sa.role,
    sa.status,
    u.email as auth_email,
    sa.created_at
FROM super_admins sa
JOIN auth.users u ON sa.user_id = u.id
WHERE sa.status = 'active'
ORDER BY sa.created_at DESC;
\`\`\`

---

## ✅ Testing & Verification

### Test 1: Create Test Organization (Will Rollback)

\`\`\`sql
BEGIN;

-- Test creating organization with annual plan
INSERT INTO organizations (
    cooperative_id,
    name,
    slug,
    email,
    subscription_plan,
    subscription_status,
    status,
    subscription_start_date,
    subscription_end_date
) VALUES (
    'TEST_COOP_001',
    'Test Cooperative',
    'test-coop-001',
    'test@example.com',
    'annual',  -- Should work now!
    'active',
    'active',
    NOW(),
    NOW() + INTERVAL '1 year'
);

-- Check if it worked
SELECT * FROM organizations WHERE cooperative_id = 'TEST_COOP_001';

-- Rollback to remove test data
ROLLBACK;
\`\`\`

### Test 2: Verify All Constraints

\`\`\`sql
-- Check subscription_plan constraint
SELECT 
    conname,
    pg_get_constraintdef(oid) as definition
FROM pg_constraint 
WHERE conrelid = 'organizations'::regclass 
AND conname LIKE '%subscription%';

-- Should show:
-- subscription_plan IN ('trial', 'monthly', '3_months', '6_months', 'annual', '1_year')
\`\`\`

### Test 3: Verify Subscription Plans

\`\`\`sql
-- View all available plans
SELECT 
    code,
    name,
    to_char(price_naira, 'L999,999,999.99') as price,
    duration_months || ' months' as duration,
    is_active,
    is_featured
FROM subscription_plans
WHERE is_active = true
ORDER BY display_order;

-- Expected to see:
-- annual | Annual Subscription | ₦3,000,000.00 | 12 months | true | true
\`\`\`

### Test 4: Activate Subscription for Test Org

\`\`\`sql
BEGIN;

-- Create test organization
INSERT INTO organizations (cooperative_id, name, slug, email, status)
VALUES ('TEST_999', 'Test Coop', 'test-999', 'test@test.com', 'active')
RETURNING id;

-- Note the ID, then activate subscription
SELECT activate_subscription(
    'ORGANIZATION-ID-HERE'::uuid,  -- Replace with ID from above
    'annual',                       -- Plan code
    'manual',                       -- Payment method
    NULL                           -- No processor
);

-- Check the result
SELECT 
    cooperative_id,
    subscription_plan,
    subscription_status,
    subscription_start_date,
    subscription_end_date,
    get_subscription_days_remaining(id) as days_remaining
FROM organizations
WHERE cooperative_id = 'TEST_999';

-- Clean up
ROLLBACK;
\`\`\`

---

## 🎯 Post-Deployment Checklist

- [ ] Ran constraint update SQL
- [ ] Created subscription_plans table
- [ ] Inserted all plan configurations
- [ ] Verified N3,000,000 annual plan exists
- [ ] Created subscription_payments table
- [ ] Created super_admins table
- [ ] Added at least one super_admin
- [ ] Tested creating organization with 'annual' plan
- [ ] Verified all helper functions work
- [ ] Updated application code matches database

---

## 🚫 Common Errors & Solutions

### Error: "violates check constraint organizations_subscription_plan_check"
**Solution:** You haven't run the constraint update SQL. Run the IMMEDIATE FIX section above.

### Error: "relation subscription_plans does not exist"
**Solution:** Create the subscription_plans table using Part 2 of the Complete System Fix.

### Error: "null value in column subscription_status"
**Solution:** The subscription_status column doesn't allow NULL. Use 'pending_payment' as default.

### Error: Cannot login as super_admin
**Solution:** 
1. Verify user exists in auth.users
2. Verify user_id exists in super_admins table
3. Check super_admin status is 'active'

---

## 📁 Related Code Files

### Backend Files
- `/app/api/admin/create-cooperative/route.ts` - Creates cooperatives with annual plan
- `/app/api/cooperative/register/route.ts` - Self-registration endpoint
- `/lib/utils/subscription.ts` - Subscription utility functions
- `/lib/types.ts` - TypeScript type definitions

### Frontend Files
- `/app/auth/cooperative/subscription/page.tsx` - Subscription management UI
- `/app/auth/super_admin/subscriptions/page.tsx` - Admin subscription management

### Database Files
- `/docs/sql/002_complete_improved_schema.sql` - Complete schema
- `/docs/sql/004_subscription_system_fix.sql` - Detailed fix script

---

## 📞 Support

If you encounter issues after following this guide:

1. Check the constraint with the diagnostic queries
2. Verify subscription_plans table has the annual plan
3. Confirm super_admin exists and is active
4. Check application logs for detailed error messages

---

**Last Updated:** 2025-01-19  
**Version:** 1.0  
**Status:** Production Ready
