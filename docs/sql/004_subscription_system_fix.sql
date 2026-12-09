-- =====================================================
-- TCSystem - Subscription System Fix & Setup
-- =====================================================
-- This script fixes the organizations_subscription_plan_check constraint
-- and sets up the complete subscription system for N3,000,000 annually
-- =====================================================
-- Version: 1.0.0
-- Created: 2026-01-19
-- Purpose: Fix constraint violation and establish proper subscription plans
-- =====================================================

-- =====================================================
-- SECTION 1: DIAGNOSTIC QUERIES (Run these first to identify issues)
-- =====================================================

-- 1.1 Check current constraint definition
SELECT 
    conname AS constraint_name,
    pg_get_constraintdef(oid) AS constraint_definition
FROM pg_constraint 
WHERE conrelid = 'organizations'::regclass 
AND conname LIKE '%subscription%';

-- 1.2 Check all current subscription_plan values in use
SELECT 
    subscription_plan, 
    subscription_status,
    COUNT(*) as count,
    ARRAY_AGG(cooperative_id) as cooperative_ids
FROM organizations 
GROUP BY subscription_plan, subscription_status
ORDER BY count DESC;

-- 1.3 Check for any NULL or invalid values
SELECT id, cooperative_id, name, subscription_plan, subscription_status, status
FROM organizations
WHERE subscription_plan NOT IN ('trial', 'monthly', '3_months', '6_months', 'annual', '1_year')
   OR subscription_plan IS NULL;

-- =====================================================
-- SECTION 2: FIX THE CONSTRAINT (Execute in order)
-- =====================================================

-- 2.1 Drop the old problematic constraint
ALTER TABLE organizations 
DROP CONSTRAINT IF EXISTS organizations_subscription_plan_check;

-- 2.2 Add the corrected constraint with all valid plan types
-- The system primarily uses 'annual' for the N3,000,000/year plan
ALTER TABLE organizations 
ADD CONSTRAINT organizations_subscription_plan_check 
CHECK (
    subscription_plan IS NULL 
    OR subscription_plan IN (
        'trial',           -- Free trial period (typically 14-30 days)
        'monthly',         -- Monthly subscription (N250,000/month - optional)
        '3_months',        -- 3-month subscription (N750,000 - optional)
        '6_months',        -- 6-month subscription (N1,500,000 - optional)
        'annual',          -- Annual subscription (N3,000,000/year) - PRIMARY PLAN
        '1_year'           -- Alias for annual (N3,000,000/year)
    )
);

-- 2.3 Also fix the subscription_status constraint
ALTER TABLE organizations 
DROP CONSTRAINT IF EXISTS organizations_subscription_status_check;

ALTER TABLE organizations 
ADD CONSTRAINT organizations_subscription_status_check 
CHECK (
    subscription_status IN (
        'trial',           -- In trial period
        'active',          -- Active paid subscription
        'expired',         -- Subscription has ended
        'paused',          -- Temporarily paused (admin action)
        'suspended',       -- Suspended for non-payment or violation
        'pending_payment', -- Awaiting payment confirmation
        'cancelled'        -- Voluntarily cancelled
    )
);

-- =====================================================
-- SECTION 3: CREATE SUBSCRIPTION_PLANS TABLE
-- =====================================================

-- 3.1 Create the subscription_plans table for better management
CREATE TABLE IF NOT EXISTS subscription_plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Plan Identification
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    
    -- Pricing (in Kobo for Paystack, display in Naira)
    price_kobo BIGINT NOT NULL,
    price_naira NUMERIC(15, 2) GENERATED ALWAYS AS (price_kobo / 100.0) STORED,
    currency TEXT DEFAULT 'NGN',
    
    -- Duration
    duration_months INTEGER NOT NULL,
    duration_days INTEGER GENERATED ALWAYS AS (duration_months * 30) STORED,
    
    -- Features (JSON for flexibility)
    features JSONB DEFAULT '[]'::jsonb,
    max_members INTEGER,
    max_staff INTEGER,
    max_loan_types INTEGER,
    
    -- Plan Status
    is_active BOOLEAN DEFAULT true,
    is_featured BOOLEAN DEFAULT false,
    display_order INTEGER DEFAULT 0,
    
    -- Paystack Integration
    paystack_plan_code TEXT,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_subscription_plans_code ON subscription_plans(code);
CREATE INDEX IF NOT EXISTS idx_subscription_plans_is_active ON subscription_plans(is_active) WHERE is_active = true;

COMMENT ON TABLE subscription_plans IS 'Available subscription plans with pricing and features';

-- 3.2 Insert the primary annual plan (N3,000,000)
INSERT INTO subscription_plans (
    code, 
    name, 
    description, 
    price_kobo, 
    duration_months,
    features,
    max_members,
    max_staff,
    max_loan_types,
    is_active,
    is_featured,
    display_order
) VALUES 
(
    'annual',
    'Annual Subscription',
    'Full access to CoovantaOS platform for 1 year. Perfect for established cooperatives.',
    300000000,  -- N3,000,000 in kobo
    12,
    '[
        "Unlimited members",
        "Unlimited staff accounts", 
        "Complete loan management system",
        "Wallet & payment processing",
        "SMS notifications",
        "Email notifications",
        "Custom branding",
        "Advanced reports",
        "Member mobile app access",
        "Priority support"
    ]'::jsonb,
    NULL,  -- Unlimited members
    NULL,  -- Unlimited staff
    NULL,  -- Unlimited loan types
    true,
    true,  -- Featured plan
    1
),
(
    'trial',
    'Free Trial',
    '14-day free trial to explore CoovantaOS features.',
    0,
    0,  -- 14 days, handled separately
    '[
        "Up to 10 members",
        "Up to 2 staff accounts",
        "Basic loan management",
        "Wallet features",
        "Email support"
    ]'::jsonb,
    10,
    2,
    3,
    true,
    false,
    0
)
ON CONFLICT (code) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    price_kobo = EXCLUDED.price_kobo,
    duration_months = EXCLUDED.duration_months,
    features = EXCLUDED.features,
    max_members = EXCLUDED.max_members,
    max_staff = EXCLUDED.max_staff,
    max_loan_types = EXCLUDED.max_loan_types,
    is_active = EXCLUDED.is_active,
    is_featured = EXCLUDED.is_featured,
    display_order = EXCLUDED.display_order,
    updated_at = NOW();

-- =====================================================
-- SECTION 4: CREATE SUBSCRIPTION_PAYMENTS TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS subscription_payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    plan_id UUID REFERENCES subscription_plans(id) ON DELETE SET NULL,
    
    -- Payment Details
    amount_kobo BIGINT NOT NULL,
    amount_naira NUMERIC(15, 2) GENERATED ALWAYS AS (amount_kobo / 100.0) STORED,
    currency TEXT DEFAULT 'NGN',
    
    -- Subscription Period
    subscription_start_date TIMESTAMPTZ NOT NULL,
    subscription_end_date TIMESTAMPTZ NOT NULL,
    
    -- Payment Status
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN (
        'pending', 'processing', 'completed', 'failed', 'refunded', 'cancelled'
    )),
    
    -- Payment Method
    payment_method TEXT CHECK (payment_method IN (
        'paystack', 'bank_transfer', 'cash', 'manual', 'free'
    )),
    
    -- Paystack Integration
    paystack_reference TEXT UNIQUE,
    paystack_transaction_id TEXT,
    paystack_access_code TEXT,
    paystack_authorization_url TEXT,
    
    -- Manual Payment Details
    bank_name TEXT,
    account_number TEXT,
    payment_proof_url TEXT,
    
    -- Processing
    processed_by UUID,
    processed_at TIMESTAMPTZ,
    notes TEXT,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subscription_payments_org ON subscription_payments(organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_subscription_payments_status ON subscription_payments(status) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_subscription_payments_reference ON subscription_payments(paystack_reference) WHERE paystack_reference IS NOT NULL;

COMMENT ON TABLE subscription_payments IS 'Subscription payment records and history';

-- =====================================================
-- SECTION 5: NORMALIZE EXISTING DATA
-- =====================================================

-- 5.1 Update any '1_year' values to 'annual' for consistency
UPDATE organizations 
SET subscription_plan = 'annual',
    updated_at = NOW()
WHERE subscription_plan = '1_year';

-- 5.2 Set NULL subscription_plan to 'annual' for active orgs
UPDATE organizations 
SET subscription_plan = 'annual',
    updated_at = NOW()
WHERE subscription_plan IS NULL 
AND status = 'active';

-- 5.3 Ensure all active organizations have proper subscription dates
UPDATE organizations 
SET 
    subscription_start_date = COALESCE(subscription_start_date, created_at),
    subscription_end_date = COALESCE(
        subscription_end_date, 
        created_at + INTERVAL '1 year'
    ),
    updated_at = NOW()
WHERE subscription_plan = 'annual' 
AND (subscription_start_date IS NULL OR subscription_end_date IS NULL);

-- 5.4 Update subscription_status based on end_date
UPDATE organizations 
SET 
    subscription_status = CASE 
        WHEN subscription_end_date < NOW() THEN 'expired'
        WHEN subscription_end_date >= NOW() THEN 'active'
        ELSE subscription_status
    END,
    updated_at = NOW()
WHERE subscription_plan IS NOT NULL
AND subscription_status NOT IN ('suspended', 'cancelled', 'paused');

-- =====================================================
-- SECTION 6: CREATE SUPER_ADMINS TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS super_admins (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    
    -- Admin Details
    full_name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT,
    
    -- Role & Permissions
    role TEXT DEFAULT 'super_admin' CHECK (role IN ('super_admin', 'admin', 'support')),
    permissions JSONB DEFAULT '{
        "manage_cooperatives": true,
        "manage_subscriptions": true,
        "manage_staff": true,
        "view_reports": true,
        "send_broadcasts": true,
        "system_settings": true
    }'::jsonb,
    
    -- Status
    status TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended')),
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    last_login TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_super_admins_user_id ON super_admins(user_id);
CREATE INDEX IF NOT EXISTS idx_super_admins_email ON super_admins(email);

COMMENT ON TABLE super_admins IS 'Platform super administrators who manage cooperatives';

-- =====================================================
-- SECTION 7: CREATE ORGANIZATION_ADMINS TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS organization_admins (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Admin Details
    full_name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT,
    
    -- Role
    role TEXT DEFAULT 'cooperative_admin' CHECK (role IN ('cooperative_admin', 'manager', 'accountant')),
    is_primary BOOLEAN DEFAULT false,
    
    -- Permissions
    permissions JSONB DEFAULT '{}'::jsonb,
    
    -- Status
    status TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended')),
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    last_login TIMESTAMPTZ,
    
    UNIQUE(user_id, organization_id)
);

CREATE INDEX IF NOT EXISTS idx_organization_admins_user_id ON organization_admins(user_id);
CREATE INDEX IF NOT EXISTS idx_organization_admins_org_id ON organization_admins(organization_id);

COMMENT ON TABLE organization_admins IS 'Cooperative administrators linked to organizations';

-- =====================================================
-- SECTION 8: CREATE COOPERATIVE_USERS TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS cooperative_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- User Details
    full_name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT,
    
    -- Role & Access
    role TEXT NOT NULL CHECK (role IN ('admin', 'loan_officer', 'accountant', 'auditor', 'staff', 'member')),
    department TEXT,
    
    -- Status
    status TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended')),
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    last_login TIMESTAMPTZ,
    
    UNIQUE(user_id, organization_id)
);

CREATE INDEX IF NOT EXISTS idx_cooperative_users_user_id ON cooperative_users(user_id);
CREATE INDEX IF NOT EXISTS idx_cooperative_users_org_id ON cooperative_users(organization_id);
CREATE INDEX IF NOT EXISTS idx_cooperative_users_role ON cooperative_users(organization_id, role);

COMMENT ON TABLE cooperative_users IS 'All users with access to a cooperative';

-- =====================================================
-- SECTION 9: HELPER FUNCTION FOR SUBSCRIPTION MANAGEMENT
-- =====================================================

-- Function to calculate subscription end date
CREATE OR REPLACE FUNCTION calculate_subscription_end_date(
    p_plan_code TEXT,
    p_start_date TIMESTAMPTZ DEFAULT NOW()
)
RETURNS TIMESTAMPTZ AS $$
DECLARE
    v_duration_months INTEGER;
BEGIN
    -- Get duration from plan
    SELECT duration_months INTO v_duration_months
    FROM subscription_plans
    WHERE code = p_plan_code AND is_active = true;
    
    -- Default to 12 months (annual) if plan not found
    IF v_duration_months IS NULL THEN
        v_duration_months := 12;
    END IF;
    
    -- Handle trial (14 days)
    IF p_plan_code = 'trial' THEN
        RETURN p_start_date + INTERVAL '14 days';
    END IF;
    
    RETURN p_start_date + (v_duration_months || ' months')::INTERVAL;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION calculate_subscription_end_date IS 'Calculates subscription end date based on plan';

-- Function to activate subscription
CREATE OR REPLACE FUNCTION activate_subscription(
    p_organization_id UUID,
    p_plan_code TEXT DEFAULT 'annual',
    p_payment_id UUID DEFAULT NULL
)
RETURNS BOOLEAN AS $$
DECLARE
    v_start_date TIMESTAMPTZ := NOW();
    v_end_date TIMESTAMPTZ;
BEGIN
    -- Calculate end date
    v_end_date := calculate_subscription_end_date(p_plan_code, v_start_date);
    
    -- Update organization
    UPDATE organizations
    SET 
        subscription_plan = p_plan_code,
        subscription_status = 'active',
        subscription_start_date = v_start_date,
        subscription_end_date = v_end_date,
        status = 'active',
        updated_at = NOW()
    WHERE id = p_organization_id;
    
    -- Update payment record if provided
    IF p_payment_id IS NOT NULL THEN
        UPDATE subscription_payments
        SET 
            status = 'completed',
            subscription_start_date = v_start_date,
            subscription_end_date = v_end_date,
            processed_at = NOW(),
            updated_at = NOW()
        WHERE id = p_payment_id;
    END IF;
    
    RETURN TRUE;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION activate_subscription IS 'Activates subscription for an organization';

-- =====================================================
-- SECTION 10: ADD SUPER_ADMIN (Customize with your user_id)
-- =====================================================

-- IMPORTANT: Replace 'YOUR_USER_ID_HERE' with the actual Supabase auth user ID
-- You can get this from auth.users table after creating a user

-- Example: Add a super admin
-- First create a user in Supabase Auth, then run:

/*
INSERT INTO super_admins (user_id, full_name, email, phone, role, status)
VALUES (
    'YOUR_USER_ID_HERE'::uuid,  -- Replace with actual user_id from auth.users
    'System Administrator',
    'admin@coovantaos.com.ng',
    '+2348012345678',
    'super_admin',
    'active'
)
ON CONFLICT (user_id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    email = EXCLUDED.email,
    phone = EXCLUDED.phone,
    role = EXCLUDED.role,
    status = EXCLUDED.status,
    updated_at = NOW();
*/

-- To find your user_id after signing up:
-- SELECT id, email, created_at FROM auth.users ORDER BY created_at DESC LIMIT 5;

-- =====================================================
-- SECTION 11: VERIFICATION QUERIES
-- =====================================================

-- 11.1 Verify constraint is correctly applied
SELECT 
    conname AS constraint_name,
    pg_get_constraintdef(oid) AS constraint_definition
FROM pg_constraint 
WHERE conrelid = 'organizations'::regclass 
AND conname LIKE '%subscription%';

-- 11.2 Verify subscription_plans table
SELECT code, name, price_naira, duration_months, is_active, is_featured 
FROM subscription_plans 
ORDER BY display_order;

-- 11.3 Verify organization data integrity
SELECT 
    id,
    cooperative_id,
    name,
    subscription_plan,
    subscription_status,
    status,
    subscription_start_date,
    subscription_end_date,
    CASE 
        WHEN subscription_end_date < NOW() THEN 'EXPIRED'
        WHEN subscription_end_date < NOW() + INTERVAL '30 days' THEN 'EXPIRING_SOON'
        ELSE 'OK'
    END as subscription_health
FROM organizations
ORDER BY created_at DESC;

-- 11.4 Test inserting a new organization (should work now)
/*
INSERT INTO organizations (
    cooperative_id, name, slug, email, 
    subscription_plan, subscription_status, status
) VALUES (
    'COOP_TEST_001', 'Test Cooperative', 'test-coop-001', 'test@example.com',
    'annual', 'pending_payment', 'pending'
);

-- Clean up test
DELETE FROM organizations WHERE cooperative_id = 'COOP_TEST_001';
*/

-- =====================================================
-- SECTION 12: ROW LEVEL SECURITY (RLS) POLICIES
-- =====================================================

-- Enable RLS on critical tables
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE super_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE cooperative_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_payments ENABLE ROW LEVEL SECURITY;

-- Policy: Super admins can see everything
CREATE POLICY IF NOT EXISTS super_admin_all_access ON organizations
FOR ALL TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM super_admins 
        WHERE user_id = auth.uid() 
        AND status = 'active'
    )
);

-- Policy: Organization admins can see their own organization
CREATE POLICY IF NOT EXISTS org_admin_own_org ON organizations
FOR SELECT TO authenticated
USING (
    id IN (
        SELECT organization_id FROM organization_admins
        WHERE user_id = auth.uid()
        AND status = 'active'
    )
);

-- Policy: Anyone can read subscription plans
CREATE POLICY IF NOT EXISTS subscription_plans_read ON subscription_plans
FOR SELECT TO authenticated
USING (is_active = true);

-- Policy: Super admins manage subscription plans
CREATE POLICY IF NOT EXISTS subscription_plans_admin ON subscription_plans
FOR ALL TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM super_admins 
        WHERE user_id = auth.uid() 
        AND status = 'active'
    )
);

-- =====================================================
-- EXECUTION COMPLETE
-- =====================================================
-- After running this script:
-- 1. The subscription_plan constraint now accepts: 'trial', 'monthly', '3_months', '6_months', 'annual', '1_year'
-- 2. The primary plan 'annual' is set at N3,000,000/year
-- 3. subscription_plans table is created with the annual plan
-- 4. All support tables (super_admins, organization_admins, etc.) are created
-- 5. Helper functions for subscription management are available
-- =====================================================
