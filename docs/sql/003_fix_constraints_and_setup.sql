-- =====================================================
-- TCSystem - Constraint Fix and Complete Setup Script
-- =====================================================
-- Version: 1.0.0
-- Purpose: Fix constraint violations and ensure proper setup
-- Run this script in Supabase SQL Editor
-- =====================================================

-- Enable extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- =====================================================
-- SECTION 1: FIX ORGANIZATIONS TABLE CONSTRAINTS
-- =====================================================

-- Drop existing constraints that may cause issues
ALTER TABLE organizations DROP CONSTRAINT IF EXISTS organizations_subscription_plan_check;
ALTER TABLE organizations DROP CONSTRAINT IF EXISTS organizations_subscription_status_check;
ALTER TABLE organizations DROP CONSTRAINT IF EXISTS organizations_status_check;

-- Normalize any existing subscription_plan data
UPDATE organizations 
SET subscription_plan = CASE 
    WHEN subscription_plan IN ('1_year', '1year', 'yearly', '12_months', '12months') THEN 'annual'
    WHEN subscription_plan IN ('3months', 'quarterly') THEN '3_months'
    WHEN subscription_plan IN ('6months', 'semi_annual') THEN '6_months'
    WHEN subscription_plan IS NULL THEN 'trial'
    ELSE subscription_plan
END;

-- Normalize subscription_status data
UPDATE organizations 
SET subscription_status = CASE 
    WHEN subscription_status IS NULL THEN 'pending_payment'
    WHEN subscription_status = 'pending' THEN 'pending_payment'
    ELSE subscription_status
END;

-- Normalize status data
UPDATE organizations 
SET status = COALESCE(status, 'pending');

-- Add corrected constraints
ALTER TABLE organizations 
ADD CONSTRAINT organizations_subscription_plan_check 
CHECK (subscription_plan IS NULL OR subscription_plan IN (
    'trial', 'monthly', '3_months', '6_months', 'annual', '1_year'
));

ALTER TABLE organizations 
ADD CONSTRAINT organizations_subscription_status_check 
CHECK (subscription_status IN (
    'trial', 'active', 'expired', 'paused', 'suspended', 'pending_payment', 'cancelled'
));

ALTER TABLE organizations 
ADD CONSTRAINT organizations_status_check 
CHECK (status IN (
    'pending', 'active', 'paused', 'suspended', 'rejected'
));

-- =====================================================
-- SECTION 2: ENSURE SUPER_ADMINS TABLE EXISTS
-- =====================================================

CREATE TABLE IF NOT EXISTS super_admins (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE NOT NULL,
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

-- Create indexes for super_admins
CREATE INDEX IF NOT EXISTS idx_super_admins_user_id ON super_admins(user_id);
CREATE INDEX IF NOT EXISTS idx_super_admins_email ON super_admins(email);
CREATE INDEX IF NOT EXISTS idx_super_admins_status ON super_admins(status) WHERE status = 'active';

-- =====================================================
-- SECTION 3: ENSURE ORGANIZATION_ADMINS TABLE EXISTS
-- =====================================================

CREATE TABLE IF NOT EXISTS organization_admins (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT,
    role TEXT DEFAULT 'admin' CHECK (role IN ('super_admin', 'admin', 'cooperative_admin', 'manager', 'staff')),
    is_primary BOOLEAN DEFAULT false,
    permissions JSONB DEFAULT '{}'::jsonb,
    status TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended')),
    last_login TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(user_id, organization_id)
);

-- Create indexes for organization_admins
CREATE INDEX IF NOT EXISTS idx_organization_admins_user_id ON organization_admins(user_id);
CREATE INDEX IF NOT EXISTS idx_organization_admins_organization_id ON organization_admins(organization_id);
CREATE INDEX IF NOT EXISTS idx_organization_admins_email ON organization_admins(email);
CREATE INDEX IF NOT EXISTS idx_organization_admins_is_primary ON organization_admins(organization_id) WHERE is_primary = true;

-- =====================================================
-- SECTION 4: ENSURE COOPERATIVE_USERS TABLE EXISTS
-- =====================================================

CREATE TABLE IF NOT EXISTS cooperative_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT,
    role TEXT DEFAULT 'staff' CHECK (role IN ('admin', 'manager', 'loan_officer', 'auditor', 'accountant', 'staff')),
    permissions JSONB DEFAULT '{}'::jsonb,
    status TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended')),
    last_login TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(user_id, organization_id)
);

-- Create indexes for cooperative_users
CREATE INDEX IF NOT EXISTS idx_cooperative_users_user_id ON cooperative_users(user_id);
CREATE INDEX IF NOT EXISTS idx_cooperative_users_organization_id ON cooperative_users(organization_id);
CREATE INDEX IF NOT EXISTS idx_cooperative_users_email ON cooperative_users(email);
CREATE INDEX IF NOT EXISTS idx_cooperative_users_role ON cooperative_users(organization_id, role);

-- =====================================================
-- SECTION 5: ENSURE MEMBERS TABLE HAS CORRECT CONSTRAINTS
-- =====================================================

ALTER TABLE members DROP CONSTRAINT IF EXISTS members_status_check;
ALTER TABLE members DROP CONSTRAINT IF EXISTS members_kyc_status_check;
ALTER TABLE members DROP CONSTRAINT IF EXISTS members_gender_check;

-- Normalize member status
UPDATE members 
SET status = CASE 
    WHEN status IS NULL THEN 'pending'
    WHEN status = 'approved' THEN 'active'
    ELSE status
END;

-- Add correct constraints
ALTER TABLE members 
ADD CONSTRAINT members_status_check 
CHECK (status IN ('pending', 'approved', 'active', 'inactive', 'suspended', 'rejected'));

ALTER TABLE members 
ADD CONSTRAINT members_kyc_status_check 
CHECK (kyc_status IS NULL OR kyc_status IN ('pending', 'verified', 'rejected'));

ALTER TABLE members 
ADD CONSTRAINT members_gender_check 
CHECK (gender IS NULL OR gender IN ('male', 'female', 'other'));

-- =====================================================
-- SECTION 6: ENSURE LOANS TABLE HAS CORRECT CONSTRAINTS
-- =====================================================

ALTER TABLE loans DROP CONSTRAINT IF EXISTS loans_status_check;

-- Add correct loan status constraint
ALTER TABLE loans 
ADD CONSTRAINT loans_status_check 
CHECK (status IN (
    'pending', 'reviewed', 'approved', 'rejected', 
    'disbursed', 'active', 'completed', 'defaulted', 'written_off'
));

-- =====================================================
-- SECTION 7: ENSURE TRANSACTIONS TABLE HAS CORRECT CONSTRAINTS
-- =====================================================

ALTER TABLE transactions DROP CONSTRAINT IF EXISTS transactions_transaction_type_check;
ALTER TABLE transactions DROP CONSTRAINT IF EXISTS transactions_status_check;

ALTER TABLE transactions 
ADD CONSTRAINT transactions_transaction_type_check 
CHECK (transaction_type IN (
    'deposit', 'withdrawal', 'transfer', 'fee', 
    'loan_disbursement', 'loan_repayment', 'contribution',
    'savings', 'shares_purchase', 'dividend_payment',
    'credit', 'debit', 'reversal'
));

ALTER TABLE transactions 
ADD CONSTRAINT transactions_status_check 
CHECK (status IN ('pending', 'processing', 'completed', 'failed', 'reversed', 'cancelled'));

-- =====================================================
-- SECTION 8: CREATE COOPERATIVE_WALLETS IF NOT EXISTS
-- =====================================================

CREATE TABLE IF NOT EXISTS cooperative_wallets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    balance NUMERIC(15, 2) DEFAULT 0,
    available_balance NUMERIC(15, 2) DEFAULT 0,
    reserved_balance NUMERIC(15, 2) DEFAULT 0,
    total_loans_disbursed NUMERIC(15, 2) DEFAULT 0,
    total_repayments_received NUMERIC(15, 2) DEFAULT 0,
    outstanding_loans NUMERIC(15, 2) DEFAULT 0,
    total_deposits NUMERIC(15, 2) DEFAULT 0,
    total_withdrawals NUMERIC(15, 2) DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(organization_id)
);

CREATE INDEX IF NOT EXISTS idx_cooperative_wallets_organization_id ON cooperative_wallets(organization_id);

-- =====================================================
-- SECTION 9: CREATE MEMBER_WALLETS IF NOT EXISTS
-- =====================================================

CREATE TABLE IF NOT EXISTS member_wallets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    balance NUMERIC(15, 2) DEFAULT 0 CHECK (balance >= 0),
    savings_balance NUMERIC(15, 2) DEFAULT 0 CHECK (savings_balance >= 0),
    shares_balance NUMERIC(15, 2) DEFAULT 0 CHECK (shares_balance >= 0),
    total_deposits NUMERIC(15, 2) DEFAULT 0,
    total_withdrawals NUMERIC(15, 2) DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(member_id, organization_id)
);

CREATE INDEX IF NOT EXISTS idx_member_wallets_member_id ON member_wallets(member_id);
CREATE INDEX IF NOT EXISTS idx_member_wallets_organization_id ON member_wallets(organization_id);

-- =====================================================
-- SECTION 10: CREATE LOAN_TYPES IF NOT EXISTS
-- =====================================================

CREATE TABLE IF NOT EXISTS loan_types (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    code TEXT,
    description TEXT,
    interest_rate NUMERIC(5, 2) NOT NULL CHECK (interest_rate >= 0 AND interest_rate <= 100),
    min_amount NUMERIC(15, 2) NOT NULL CHECK (min_amount > 0),
    max_amount NUMERIC(15, 2) NOT NULL CHECK (max_amount >= min_amount),
    min_duration_months INTEGER NOT NULL CHECK (min_duration_months > 0),
    max_duration_months INTEGER NOT NULL CHECK (max_duration_months >= min_duration_months),
    min_membership_months INTEGER DEFAULT 0,
    min_savings_balance NUMERIC(15, 2) DEFAULT 0,
    max_active_loans INTEGER DEFAULT 1,
    processing_fee_percentage NUMERIC(5, 2) DEFAULT 0,
    processing_fee_fixed NUMERIC(15, 2) DEFAULT 0,
    requires_approval BOOLEAN DEFAULT true,
    auto_approve_limit NUMERIC(15, 2),
    requires_guarantor BOOLEAN DEFAULT true,
    status TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(organization_id, code)
);

CREATE INDEX IF NOT EXISTS idx_loan_types_organization_id ON loan_types(organization_id);
CREATE INDEX IF NOT EXISTS idx_loan_types_status ON loan_types(organization_id, status);

-- =====================================================
-- SECTION 11: CREATE CUSTOM_FIELDS IF NOT EXISTS
-- =====================================================

CREATE TABLE IF NOT EXISTS custom_fields (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    field_name TEXT NOT NULL,
    field_label TEXT NOT NULL,
    field_type TEXT NOT NULL CHECK (field_type IN ('text', 'number', 'date', 'select', 'checkbox', 'textarea', 'email', 'phone', 'file')),
    field_options JSONB,
    is_required BOOLEAN DEFAULT false,
    display_order INTEGER DEFAULT 0,
    category TEXT DEFAULT 'member' CHECK (category IN ('member', 'loan', 'service')),
    status TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_custom_fields_organization_id ON custom_fields(organization_id);
CREATE INDEX IF NOT EXISTS idx_custom_fields_category ON custom_fields(organization_id, category);

-- =====================================================
-- SECTION 12: CREATE SERVICES TABLE IF NOT EXISTS
-- =====================================================

CREATE TABLE IF NOT EXISTS services (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    code TEXT,
    description TEXT,
    service_type TEXT DEFAULT 'general' CHECK (service_type IN ('general', 'loan', 'savings', 'insurance', 'investment', 'other')),
    price NUMERIC(15, 2) DEFAULT 0 CHECK (price >= 0),
    is_recurring BOOLEAN DEFAULT false,
    recurring_frequency TEXT CHECK (recurring_frequency IN ('daily', 'weekly', 'monthly', 'quarterly', 'yearly')),
    requires_approval BOOLEAN DEFAULT true,
    max_applicants INTEGER,
    application_deadline DATE,
    requirements TEXT,
    terms_conditions TEXT,
    status TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'coming_soon')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_services_organization_id ON services(organization_id);
CREATE INDEX IF NOT EXISTS idx_services_status ON services(organization_id, status);
CREATE INDEX IF NOT EXISTS idx_services_service_type ON services(organization_id, service_type);

-- =====================================================
-- SECTION 13: CREATE SERVICE_APPLICATIONS IF NOT EXISTS
-- =====================================================

CREATE TABLE IF NOT EXISTS service_applications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    service_id UUID NOT NULL REFERENCES services(id) ON DELETE CASCADE,
    member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    application_data JSONB DEFAULT '{}'::jsonb,
    status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'completed', 'cancelled')),
    rejection_reason TEXT,
    notes TEXT,
    reviewed_by UUID,
    reviewed_at TIMESTAMPTZ,
    approved_by UUID,
    approved_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_service_applications_organization_id ON service_applications(organization_id);
CREATE INDEX IF NOT EXISTS idx_service_applications_service_id ON service_applications(service_id);
CREATE INDEX IF NOT EXISTS idx_service_applications_member_id ON service_applications(member_id);
CREATE INDEX IF NOT EXISTS idx_service_applications_status ON service_applications(organization_id, status);

-- =====================================================
-- SECTION 14: CREATE AUDIT_LOGS IF NOT EXISTS
-- =====================================================

CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
    user_id UUID,
    user_type TEXT CHECK (user_type IN ('super_admin', 'admin', 'staff', 'member', 'system')),
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id UUID,
    old_data JSONB,
    new_data JSONB,
    ip_address INET,
    user_agent TEXT,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_organization_id ON audit_logs(organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id ON audit_logs(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);

-- =====================================================
-- SECTION 15: CREATE PAYSTACK_SETTINGS IF NOT EXISTS
-- =====================================================

CREATE TABLE IF NOT EXISTS paystack_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    public_key TEXT,
    secret_key TEXT,
    webhook_secret TEXT,
    is_enabled BOOLEAN DEFAULT false,
    is_verified BOOLEAN DEFAULT false,
    dva_enabled BOOLEAN DEFAULT false,
    bank_code TEXT,
    account_name TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(organization_id)
);

CREATE INDEX IF NOT EXISTS idx_paystack_settings_organization_id ON paystack_settings(organization_id);

-- =====================================================
-- SECTION 16: CREATE SYSTEM_SETTINGS IF NOT EXISTS
-- =====================================================

CREATE TABLE IF NOT EXISTS system_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    setting_key TEXT UNIQUE NOT NULL,
    setting_value JSONB NOT NULL,
    description TEXT,
    category TEXT DEFAULT 'general',
    is_public BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Insert default system settings
INSERT INTO system_settings (setting_key, setting_value, description, category)
VALUES 
    ('paystack_public_key', '"pk_test_xxx"'::jsonb, 'Paystack Public Key', 'payment'),
    ('paystack_secret_key', '"sk_test_xxx"'::jsonb, 'Paystack Secret Key', 'payment'),
    ('platform_fee_percentage', '2.5'::jsonb, 'Platform fee percentage', 'billing'),
    ('subscription_plans', '{"trial": {"days": 14, "price": 0}, "monthly": {"days": 30, "price": 5000}, "3_months": {"days": 90, "price": 12000}, "6_months": {"days": 180, "price": 22000}, "annual": {"days": 365, "price": 40000}}'::jsonb, 'Subscription plans configuration', 'billing'),
    ('sms_provider', '"termii"'::jsonb, 'SMS Provider', 'notification'),
    ('email_provider', '"resend"'::jsonb, 'Email Provider', 'notification')
ON CONFLICT (setting_key) DO NOTHING;

-- =====================================================
-- SECTION 17: CREATE BROADCASTS IF NOT EXISTS
-- =====================================================

CREATE TABLE IF NOT EXISTS broadcasts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    channel TEXT DEFAULT 'all' CHECK (channel IN ('all', 'email', 'sms', 'in_app')),
    target_type TEXT DEFAULT 'all' CHECK (target_type IN ('all', 'cooperatives', 'members', 'specific')),
    target_ids UUID[],
    status TEXT DEFAULT 'draft' CHECK (status IN ('draft', 'scheduled', 'sent', 'cancelled')),
    scheduled_at TIMESTAMPTZ,
    sent_at TIMESTAMPTZ,
    sent_by UUID,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_broadcasts_status ON broadcasts(status);
CREATE INDEX IF NOT EXISTS idx_broadcasts_scheduled_at ON broadcasts(scheduled_at) WHERE status = 'scheduled';

-- =====================================================
-- SECTION 18: VERIFICATION QUERIES
-- =====================================================

-- Verify constraints are set correctly
DO $$
DECLARE
    constraint_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO constraint_count
    FROM pg_constraint
    WHERE conrelid = 'organizations'::regclass
    AND contype = 'c';
    
    RAISE NOTICE 'Organizations table has % CHECK constraints', constraint_count;
END $$;

-- Display all constraints on organizations table
SELECT 
    conname AS constraint_name,
    pg_get_constraintdef(oid) AS constraint_definition
FROM pg_constraint
WHERE conrelid = 'organizations'::regclass
AND contype = 'c'
ORDER BY conname;

-- =====================================================
-- DONE!
-- =====================================================
-- Run this query to test cooperative creation:
/*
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
    'annual',
    'pending_payment',
    'pending'
);

-- Then delete the test record:
DELETE FROM organizations WHERE name = 'Test Cooperative';
*/
