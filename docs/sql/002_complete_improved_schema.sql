-- =====================================================
-- TCSystem (CoovantaOS) - Complete & Improved Database Schema
-- =====================================================
-- Version: 2.0.0
-- Created: 2026-01-18
-- Description: Comprehensive schema with all missing tables, 
--              proper constraints, indexes, RLS policies, and optimizations
-- =====================================================

-- Enable Required Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- =====================================================
-- CORE TABLES
-- =====================================================

-- TABLE 1: ORGANIZATIONS
CREATE TABLE IF NOT EXISTS organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cooperative_id TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    email TEXT NOT NULL,
    phone TEXT,
    address TEXT,
    registration_number TEXT,
    
    -- Subscription Management
    subscription_plan TEXT CHECK (subscription_plan IS NULL OR subscription_plan IN ('trial', 'monthly', '3_months', '6_months', 'annual', '1_year')),
    subscription_status TEXT NOT NULL DEFAULT 'pending_payment' CHECK (subscription_status IN ('trial', 'active', 'expired', 'paused', 'suspended', 'pending_payment', 'cancelled')),
    subscription_start_date TIMESTAMPTZ,
    subscription_end_date TIMESTAMPTZ,
    
    -- Organization Status
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'paused', 'suspended', 'rejected')),
    
    -- Notification Settings
    notification_email TEXT,
    notification_phone TEXT,
    email_alerts_enabled BOOLEAN DEFAULT true,
    sms_alerts_enabled BOOLEAN DEFAULT true,
    
    -- Settings
    settings JSONB DEFAULT '{}'::jsonb,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_organizations_cooperative_id ON organizations(cooperative_id);
CREATE INDEX idx_organizations_slug ON organizations(slug);
CREATE INDEX idx_organizations_status ON organizations(status) WHERE deleted_at IS NULL;
CREATE INDEX idx_organizations_subscription_status ON organizations(subscription_status);
CREATE INDEX idx_organizations_subscription_end_date ON organizations(subscription_end_date) WHERE subscription_status = 'active';

COMMENT ON TABLE organizations IS 'Cooperative organizations with multi-tenant isolation';

-- TABLE 2: MEMBERS
CREATE TABLE IF NOT EXISTS members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    member_id TEXT NOT NULL,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    
    -- Personal Information
    first_name TEXT,
    last_name TEXT,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT,
    address TEXT,
    occupation TEXT,
    date_of_birth DATE,
    gender TEXT CHECK (gender IN ('male', 'female', 'other')),
    
    -- Authentication
    password_hash TEXT,
    password_changed BOOLEAN DEFAULT false,
    password_changed_at TIMESTAMPTZ,
    login_attempts INTEGER DEFAULT 0,
    locked_until TIMESTAMPTZ,
    last_login TIMESTAMPTZ,
    
    -- Banking Information
    bank_account_number TEXT,
    bank_account_name TEXT,
    bank_code TEXT,
    bvn TEXT, -- Bank Verification Number (Nigeria)
    
    -- Virtual Account (Paystack DVA)
    virtual_account_number TEXT,
    virtual_account_bank TEXT,
    virtual_account_name TEXT,
    paystack_customer_code TEXT,
    
    -- KYC Status
    kyc_status TEXT DEFAULT 'pending' CHECK (kyc_status IN ('pending', 'verified', 'rejected')),
    kyc_verified_at TIMESTAMPTZ,
    
    -- Membership Status
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'active', 'inactive', 'suspended', 'rejected')),
    join_date TIMESTAMPTZ,
    date_joined TIMESTAMPTZ,
    rejection_reason TEXT,
    
    -- Custom Fields Data
    custom_fields JSONB DEFAULT '{}'::jsonb,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    deleted_at TIMESTAMPTZ,
    
    UNIQUE(organization_id, member_id),
    UNIQUE(organization_id, email),
    CHECK (email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$')
);

CREATE INDEX idx_members_organization_id ON members(organization_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_members_member_id ON members(member_id);
CREATE INDEX idx_members_email ON members(email);
CREATE INDEX idx_members_status ON members(organization_id, status) WHERE deleted_at IS NULL;
CREATE INDEX idx_members_user_id ON members(user_id) WHERE user_id IS NOT NULL;
CREATE INDEX idx_members_phone ON members(phone) WHERE phone IS NOT NULL;
CREATE INDEX idx_members_custom_fields ON members USING GIN (custom_fields) WHERE custom_fields != '{}'::jsonb;

COMMENT ON TABLE members IS 'Cooperative members with KYC and authentication';

-- TABLE 3: MEMBER_WALLETS
CREATE TABLE IF NOT EXISTS member_wallets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Wallet Balances
    balance NUMERIC(15, 2) DEFAULT 0 CHECK (balance >= 0),
    savings_balance NUMERIC(15, 2) DEFAULT 0 CHECK (savings_balance >= 0),
    shares_balance NUMERIC(15, 2) DEFAULT 0 CHECK (shares_balance >= 0),
    
    -- Transaction Totals
    total_deposits NUMERIC(15, 2) DEFAULT 0 CHECK (total_deposits >= 0),
    total_withdrawals NUMERIC(15, 2) DEFAULT 0 CHECK (total_withdrawals >= 0),
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    UNIQUE(member_id, organization_id)
);

CREATE INDEX idx_member_wallets_member_id ON member_wallets(member_id);
CREATE INDEX idx_member_wallets_organization_id ON member_wallets(organization_id);

COMMENT ON TABLE member_wallets IS 'Member financial wallets with savings and shares';

-- TABLE 4: COOPERATIVE_WALLETS
CREATE TABLE IF NOT EXISTS cooperative_wallets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Wallet Balances
    balance NUMERIC(15, 2) DEFAULT 0,
    available_balance NUMERIC(15, 2) DEFAULT 0,
    reserved_balance NUMERIC(15, 2) DEFAULT 0,
    
    -- Loan Tracking
    total_loans_disbursed NUMERIC(15, 2) DEFAULT 0,
    total_repayments_received NUMERIC(15, 2) DEFAULT 0,
    outstanding_loans NUMERIC(15, 2) DEFAULT 0,
    
    -- Transaction Totals
    total_deposits NUMERIC(15, 2) DEFAULT 0,
    total_withdrawals NUMERIC(15, 2) DEFAULT 0,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    UNIQUE(organization_id),
    CHECK (available_balance >= 0),
    CHECK (balance = available_balance + reserved_balance)
);

CREATE INDEX idx_cooperative_wallets_organization_id ON cooperative_wallets(organization_id);

COMMENT ON TABLE cooperative_wallets IS 'Organizational wallet with balance tracking';

-- TABLE 5: LOAN_TYPES
CREATE TABLE IF NOT EXISTS loan_types (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Loan Type Details
    name TEXT NOT NULL,
    code TEXT,
    description TEXT,
    
    -- Loan Parameters
    interest_rate NUMERIC(5, 2) NOT NULL CHECK (interest_rate >= 0 AND interest_rate <= 100),
    min_amount NUMERIC(15, 2) NOT NULL CHECK (min_amount > 0),
    max_amount NUMERIC(15, 2) NOT NULL CHECK (max_amount >= min_amount),
    min_duration_months INTEGER NOT NULL CHECK (min_duration_months > 0),
    max_duration_months INTEGER NOT NULL CHECK (max_duration_months >= min_duration_months),
    
    -- Eligibility Criteria
    min_membership_months INTEGER DEFAULT 0,
    min_savings_balance NUMERIC(15, 2) DEFAULT 0,
    max_active_loans INTEGER DEFAULT 1,
    
    -- Fees
    processing_fee_percentage NUMERIC(5, 2) DEFAULT 0 CHECK (processing_fee_percentage >= 0 AND processing_fee_percentage <= 100),
    processing_fee_fixed NUMERIC(15, 2) DEFAULT 0 CHECK (processing_fee_fixed >= 0),
    
    -- Approval Settings
    requires_approval BOOLEAN DEFAULT true,
    auto_approve_limit NUMERIC(15, 2),
    requires_guarantor BOOLEAN DEFAULT true,
    
    -- Status
    status TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    UNIQUE(organization_id, code)
);

CREATE INDEX idx_loan_types_organization_id ON loan_types(organization_id);
CREATE INDEX idx_loan_types_status ON loan_types(organization_id, status);

COMMENT ON TABLE loan_types IS 'Loan product templates with eligibility rules';

-- TABLE 6: LOANS
CREATE TABLE IF NOT EXISTS loans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    loan_type_id UUID REFERENCES loan_types(id) ON DELETE SET NULL,
    
    -- Loan Amount Details
    loan_amount NUMERIC(15, 2) NOT NULL CHECK (loan_amount > 0),
    interest_rate NUMERIC(5, 2) NOT NULL CHECK (interest_rate >= 0),
    duration_months INTEGER NOT NULL CHECK (duration_months > 0),
    total_amount NUMERIC(15, 2) NOT NULL CHECK (total_amount >= loan_amount),
    monthly_payment NUMERIC(15, 2) NOT NULL CHECK (monthly_payment > 0),
    
    -- Balance Tracking
    balance NUMERIC(15, 2) NOT NULL CHECK (balance >= 0),
    amount_paid NUMERIC(15, 2) DEFAULT 0 CHECK (amount_paid >= 0),
    
    -- Fees
    processing_fee NUMERIC(15, 2) DEFAULT 0,
    insurance_fee NUMERIC(15, 2) DEFAULT 0,
    late_payment_fee NUMERIC(15, 2) DEFAULT 0,
    
    -- Loan Purpose & Details
    purpose TEXT,
    additional_notes TEXT,
    admin_notes TEXT,
    
    -- Application Details
    applicant_address TEXT,
    employment_status TEXT,
    employer_name TEXT,
    employer_address TEXT,
    monthly_income NUMERIC(15, 2),
    
    -- Guarantor Information
    guarantor_name TEXT,
    guarantor_phone TEXT,
    guarantor_email TEXT,
    guarantor_address TEXT,
    guarantor_relationship TEXT,
    guarantor_occupation TEXT,
    guarantor_member_id UUID REFERENCES members(id) ON DELETE SET NULL,
    
    -- Banking Information
    bank_account_number TEXT,
    bank_account_name TEXT,
    bank_code TEXT,
    
    -- Paystack DVA Information
    paystack_account_number TEXT,
    paystack_account_name TEXT,
    paystack_bank_name TEXT,
    paystack_customer_code TEXT,
    
    -- Loan Status
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'reviewed', 'approved', 'rejected', 'disbursed', 'active', 'completed', 'defaulted', 'written_off')),
    rejection_reason TEXT,
    
    -- Important Dates
    application_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    reviewed_at TIMESTAMPTZ,
    reviewed_by UUID,
    approval_date TIMESTAMPTZ,
    approved_by UUID,
    disbursement_date TIMESTAMPTZ,
    due_date TIMESTAMPTZ,
    completion_date TIMESTAMPTZ,
    
    -- Repayment Tracking
    last_payment_date TIMESTAMPTZ,
    next_payment_date TIMESTAMPTZ,
    missed_payments INTEGER DEFAULT 0,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    CHECK (amount_paid <= total_amount),
    CHECK (balance + amount_paid = total_amount)
);

CREATE INDEX idx_loans_organization_id ON loans(organization_id);
CREATE INDEX idx_loans_member_id ON loans(member_id);
CREATE INDEX idx_loans_loan_type_id ON loans(loan_type_id) WHERE loan_type_id IS NOT NULL;
CREATE INDEX idx_loans_status ON loans(organization_id, status);
CREATE INDEX idx_loans_application_date ON loans(application_date DESC);
CREATE INDEX idx_loans_active ON loans(organization_id, member_id) WHERE status IN ('approved', 'disbursed', 'active');
CREATE INDEX idx_loans_overdue ON loans(organization_id) WHERE status = 'active' AND next_payment_date < NOW();

COMMENT ON TABLE loans IS 'Loan applications with approval workflow and repayment tracking';

-- TABLE 7: LOAN_SCHEDULES
CREATE TABLE IF NOT EXISTS loan_schedules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    loan_id UUID NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Schedule Details
    installment_number INTEGER NOT NULL,
    due_date DATE NOT NULL,
    
    -- Amount Breakdown
    principal_amount NUMERIC(15, 2) NOT NULL,
    interest_amount NUMERIC(15, 2) NOT NULL,
    total_amount NUMERIC(15, 2) NOT NULL,
    
    -- Payment Status
    amount_paid NUMERIC(15, 2) DEFAULT 0,
    balance NUMERIC(15, 2) NOT NULL,
    status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'partial', 'paid', 'overdue')),
    
    -- Payment Details
    paid_date TIMESTAMPTZ,
    days_overdue INTEGER DEFAULT 0,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    UNIQUE(loan_id, installment_number),
    CHECK (amount_paid <= total_amount),
    CHECK (balance = total_amount - amount_paid)
);

CREATE INDEX idx_loan_schedules_loan_id ON loan_schedules(loan_id);
CREATE INDEX idx_loan_schedules_due_date ON loan_schedules(due_date) WHERE status IN ('pending', 'partial', 'overdue');
CREATE INDEX idx_loan_schedules_overdue ON loan_schedules(organization_id, due_date) WHERE status != 'paid' AND due_date < CURRENT_DATE;

COMMENT ON TABLE loan_schedules IS 'Pre-calculated loan repayment schedules';

-- TABLE 8: REPAYMENTS
CREATE TABLE IF NOT EXISTS repayments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    loan_id UUID NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    schedule_id UUID REFERENCES loan_schedules(id) ON DELETE SET NULL,
    
    -- Repayment Details
    amount NUMERIC(15, 2) NOT NULL CHECK (amount > 0),
    principal_portion NUMERIC(15, 2) DEFAULT 0,
    interest_portion NUMERIC(15, 2) DEFAULT 0,
    penalty_portion NUMERIC(15, 2) DEFAULT 0,
    
    -- Payment Information
    payment_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    payment_method TEXT,
    reference_number TEXT,
    
    -- Source
    source TEXT DEFAULT 'manual' CHECK (source IN ('manual', 'automatic', 'wallet_deduction', 'bank_transfer', 'online')),
    
    -- Receipt
    receipt_number TEXT,
    receipt_url TEXT,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_repayments_loan_id ON repayments(loan_id);
CREATE INDEX idx_repayments_member_id ON repayments(member_id);
CREATE INDEX idx_repayments_organization_id ON repayments(organization_id);
CREATE INDEX idx_repayments_payment_date ON repayments(payment_date DESC);
CREATE INDEX idx_repayments_reference_number ON repayments(reference_number) WHERE reference_number IS NOT NULL;

COMMENT ON TABLE repayments IS 'Loan repayment transactions with detailed breakdown';

-- TABLE 9: TRANSACTIONS
CREATE TABLE IF NOT EXISTS transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    member_id UUID REFERENCES members(id) ON DELETE CASCADE,
    loan_id UUID REFERENCES loans(id) ON DELETE SET NULL,
    wallet_id UUID,
    
    -- Transaction Details
    transaction_type TEXT NOT NULL CHECK (transaction_type IN (
        'deposit', 'withdrawal', 'transfer', 'fee', 
        'loan_disbursement', 'loan_repayment', 'contribution',
        'savings', 'shares_purchase', 'dividend_payment'
    )),
    amount NUMERIC(15, 2) NOT NULL CHECK (amount != 0),
    
    -- Balance Tracking
    balance_before NUMERIC(15, 2),
    balance_after NUMERIC(15, 2),
    
    -- Transaction Status
    status TEXT DEFAULT 'completed' CHECK (status IN ('pending', 'processing', 'completed', 'failed', 'reversed', 'cancelled')),
    failure_reason TEXT,
    
    -- Payment Details
    payment_method TEXT,
    payment_channel TEXT,
    reference_number TEXT UNIQUE,
    external_reference TEXT,
    
    -- Description
    description TEXT,
    narration TEXT,
    
    -- Additional Information
    metadata JSONB DEFAULT '{}'::jsonb,
    
    -- Processing Info
    processed_by UUID,
    processed_at TIMESTAMPTZ,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_transactions_organization_id ON transactions(organization_id, created_at DESC);
CREATE INDEX idx_transactions_member_id ON transactions(member_id, created_at DESC) WHERE member_id IS NOT NULL;
CREATE INDEX idx_transactions_loan_id ON transactions(loan_id) WHERE loan_id IS NOT NULL;
CREATE INDEX idx_transactions_transaction_type ON transactions(organization_id, transaction_type, created_at DESC);
CREATE INDEX idx_transactions_status ON transactions(status) WHERE status != 'completed';
CREATE INDEX idx_transactions_reference_number ON transactions(reference_number) WHERE reference_number IS NOT NULL;
CREATE INDEX idx_transactions_metadata ON transactions USING GIN (metadata);

COMMENT ON TABLE transactions IS 'All financial transactions with comprehensive tracking';

-- TABLE 10: CONTRIBUTIONS
CREATE TABLE IF NOT EXISTS contributions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    transaction_id UUID REFERENCES transactions(id) ON DELETE SET NULL,
    
    -- Contribution Details
    amount NUMERIC(15, 2) NOT NULL CHECK (amount > 0),
    contribution_type TEXT NOT NULL CHECK (contribution_type IN ('savings', 'shares', 'entrance_fee', 'monthly_dues', 'special_levy', 'other')),
    description TEXT,
    
    -- Payment Information
    contribution_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    payment_method TEXT,
    reference_number TEXT,
    
    -- Status
    status TEXT DEFAULT 'completed' CHECK (status IN ('pending', 'completed', 'cancelled')),
    
    -- Receipt
    receipt_number TEXT,
    receipt_url TEXT,
    
    -- Recorded By
    recorded_by UUID,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_contributions_organization_id ON contributions(organization_id);
CREATE INDEX idx_contributions_member_id ON contributions(member_id, contribution_date DESC);
CREATE INDEX idx_contributions_contribution_type ON contributions(organization_id, contribution_type);
CREATE INDEX idx_contributions_contribution_date ON contributions(contribution_date DESC);

COMMENT ON TABLE contributions IS 'Member contributions including savings, shares, and fees';

-- TABLE 11: SAVINGS_PLANS
CREATE TABLE IF NOT EXISTS savings_plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Plan Details
    plan_name TEXT NOT NULL,
    plan_type TEXT DEFAULT 'fixed_target' CHECK (plan_type IN ('fixed_target', 'recurring', 'flexible')),
    target_amount NUMERIC(15, 2) NOT NULL CHECK (target_amount > 0),
    current_amount NUMERIC(15, 2) DEFAULT 0 CHECK (current_amount >= 0),
    
    -- Duration
    start_date DATE NOT NULL,
    maturity_date DATE,
    withdrawal_date DATE,
    
    -- Auto Debit Settings
    auto_debit_enabled BOOLEAN DEFAULT false,
    auto_debit_amount NUMERIC(15, 2),
    auto_debit_frequency TEXT CHECK (auto_debit_frequency IN ('daily', 'weekly', 'monthly', 'quarterly', 'yearly')),
    last_auto_debit_date DATE,
    next_auto_debit_date DATE,
    
    -- Interest
    interest_rate NUMERIC(5, 2) DEFAULT 0 CHECK (interest_rate >= 0),
    interest_earned NUMERIC(15, 2) DEFAULT 0,
    
    -- Status
    status TEXT DEFAULT 'active' CHECK (status IN ('active', 'paused', 'completed', 'cancelled')),
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    CHECK (current_amount <= target_amount)
);

CREATE INDEX idx_savings_plans_member_id ON savings_plans(member_id);
CREATE INDEX idx_savings_plans_organization_id ON savings_plans(organization_id);
CREATE INDEX idx_savings_plans_status ON savings_plans(status);
CREATE INDEX idx_savings_plans_auto_debit ON savings_plans(next_auto_debit_date) WHERE auto_debit_enabled = true AND status = 'active';

COMMENT ON TABLE savings_plans IS 'Member savings goals with auto-debit functionality';

-- TABLE 12: COOPERATIVE_SERVICES
CREATE TABLE IF NOT EXISTS cooperative_services (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Service Details
    service_name TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT,
    
    -- Pricing
    price NUMERIC(15, 2),
    interest_rate NUMERIC(5, 2) CHECK (interest_rate IS NULL OR (interest_rate >= 0 AND interest_rate <= 100)),
    min_amount NUMERIC(15, 2),
    max_amount NUMERIC(15, 2),
    repayment_period_months INTEGER,
    
    -- Service Information
    image_url TEXT,
    eligibility_rules TEXT,
    application_instructions TEXT,
    required_documents JSONB DEFAULT '[]'::jsonb,
    
    -- Approval Settings
    requires_approval BOOLEAN DEFAULT true,
    auto_approve_limit NUMERIC(15, 2),
    
    -- Status
    status TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'archived')),
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_cooperative_services_organization_id ON cooperative_services(organization_id);
CREATE INDEX idx_cooperative_services_category ON cooperative_services(organization_id, category);
CREATE INDEX idx_cooperative_services_status ON cooperative_services(status) WHERE status = 'active';
CREATE INDEX idx_cooperative_services_documents ON cooperative_services USING GIN (required_documents);

COMMENT ON TABLE cooperative_services IS 'Services and products offered by cooperatives';

-- TABLE 13: SERVICE_APPLICATIONS
CREATE TABLE IF NOT EXISTS service_applications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    service_id UUID NOT NULL REFERENCES cooperative_services(id) ON DELETE CASCADE,
    member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Application Details
    requested_amount NUMERIC(15, 2),
    purpose TEXT,
    additional_notes TEXT,
    admin_notes TEXT,
    
    -- Submitted Documents
    documents JSONB DEFAULT '[]'::jsonb,
    
    -- Status
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'under_review', 'approved', 'rejected', 'cancelled')),
    rejection_reason TEXT,
    
    -- Approval Information
    application_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    reviewed_at TIMESTAMPTZ,
    reviewed_by UUID,
    approved_at TIMESTAMPTZ,
    approved_by UUID,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_service_applications_service_id ON service_applications(service_id);
CREATE INDEX idx_service_applications_member_id ON service_applications(member_id, created_at DESC);
CREATE INDEX idx_service_applications_organization_id ON service_applications(organization_id);
CREATE INDEX idx_service_applications_status ON service_applications(organization_id, status);

COMMENT ON TABLE service_applications IS 'Member applications for cooperative services';

-- =====================================================
-- USER MANAGEMENT TABLES
-- =====================================================

-- TABLE 14: ORGANIZATION_ADMINS
CREATE TABLE IF NOT EXISTS organization_admins (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    
    -- Admin Details
    full_name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT,
    
    -- Role & Permissions
    role TEXT DEFAULT 'admin' CHECK (role IN ('super_admin', 'admin', 'manager')),
    permissions JSONB DEFAULT '{}'::jsonb,
    is_primary BOOLEAN DEFAULT false,
    
    -- Status
    status TEXT DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'inactive')),
    
    -- Login Tracking
    last_login TIMESTAMPTZ,
    login_count INTEGER DEFAULT 0,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    UNIQUE(organization_id, email)
);

CREATE INDEX idx_organization_admins_organization_id ON organization_admins(organization_id);
CREATE INDEX idx_organization_admins_user_id ON organization_admins(user_id) WHERE user_id IS NOT NULL;
CREATE INDEX idx_organization_admins_email ON organization_admins(email);
CREATE INDEX idx_organization_admins_status ON organization_admins(status);

COMMENT ON TABLE organization_admins IS 'Cooperative administrators with role-based access';

-- TABLE 15: COOPERATIVE_USERS (Staff)
CREATE TABLE IF NOT EXISTS cooperative_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    member_id UUID REFERENCES members(id) ON DELETE SET NULL,
    
    -- User Details
    full_name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT,
    
    -- Role & Permissions
    role TEXT NOT NULL CHECK (role IN ('admin', 'loan_officer', 'auditor', 'account_officer', 'cashier', 'secretary')),
    permissions JSONB DEFAULT '{}'::jsonb,
    department TEXT,
    
    -- Status
    status TEXT DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'inactive', 'terminated')),
    
    -- Employment Details
    employee_id TEXT,
    hire_date DATE,
    termination_date DATE,
    
    -- Login Information
    login_url TEXT,
    last_login TIMESTAMPTZ,
    login_count INTEGER DEFAULT 0,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    UNIQUE(organization_id, email)
);

CREATE INDEX idx_cooperative_users_organization_id ON cooperative_users(organization_id);
CREATE INDEX idx_cooperative_users_user_id ON cooperative_users(user_id) WHERE user_id IS NOT NULL;
CREATE INDEX idx_cooperative_users_member_id ON cooperative_users(member_id) WHERE member_id IS NOT NULL;
CREATE INDEX idx_cooperative_users_role ON cooperative_users(organization_id, role);
CREATE INDEX idx_cooperative_users_status ON cooperative_users(status);

COMMENT ON TABLE cooperative_users IS 'Cooperative staff members with role-based permissions';

-- TABLE 16: SUPER_ADMINS (Platform Administrators)
CREATE TABLE IF NOT EXISTS super_admins (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    
    -- Admin Details
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    phone TEXT,
    
    -- Role
    role TEXT NOT NULL CHECK (role IN ('registration_handler', 'approval_handler', 'support_handler', 'manager', 'super_admin', 'developer')),
    
    -- Permissions
    permissions JSONB DEFAULT '{}'::jsonb,
    
    -- Assigned Cooperatives
    assigned_cooperatives JSONB DEFAULT '[]'::jsonb,
    
    -- Status
    status TEXT DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'inactive')),
    
    -- Login Tracking
    last_login TIMESTAMPTZ,
    login_count INTEGER DEFAULT 0,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_super_admins_user_id ON super_admins(user_id);
CREATE INDEX idx_super_admins_email ON super_admins(email);
CREATE INDEX idx_super_admins_role ON super_admins(role);
CREATE INDEX idx_super_admins_status ON super_admins(status);

COMMENT ON TABLE super_admins IS 'Platform-level administrators and managers';

-- =====================================================
-- CONFIGURATION TABLES
-- =====================================================

-- TABLE 17: CUSTOM_MEMBER_FIELDS
CREATE TABLE IF NOT EXISTS custom_member_fields (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Field Configuration
    field_name TEXT NOT NULL,
    field_type TEXT NOT NULL CHECK (field_type IN ('text', 'email', 'phone', 'date', 'number', 'select', 'textarea', 'checkbox', 'file')),
    field_label TEXT NOT NULL,
    is_required BOOLEAN DEFAULT false,
    
    -- Validation
    validation_rules JSONB DEFAULT '{}'::jsonb,
    
    -- Field Options (for select, radio, checkbox)
    options JSONB DEFAULT '[]'::jsonb,
    
    -- Display Settings
    placeholder TEXT,
    help_text TEXT,
    display_order INTEGER DEFAULT 0,
    show_in_profile BOOLEAN DEFAULT true,
    show_in_registration BOOLEAN DEFAULT false,
    
    -- Status
    is_active BOOLEAN DEFAULT true,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    UNIQUE(organization_id, field_name)
);

CREATE INDEX idx_custom_member_fields_organization_id ON custom_member_fields(organization_id);
CREATE INDEX idx_custom_member_fields_display_order ON custom_member_fields(organization_id, display_order) WHERE is_active = true;

COMMENT ON TABLE custom_member_fields IS 'Organization-specific custom fields for member profiles';

-- TABLE 18: PAYSTACK_SETTINGS
CREATE TABLE IF NOT EXISTS paystack_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Paystack Credentials (encrypted)
    public_key TEXT NOT NULL,
    secret_key TEXT NOT NULL, -- Should be encrypted with pgcrypto
    
    -- Settings
    is_active BOOLEAN DEFAULT true,
    test_mode BOOLEAN DEFAULT true,
    
    -- Subaccount (for split payments)
    subaccount_code TEXT,
    settlement_bank TEXT,
    account_number TEXT,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    UNIQUE(organization_id)
);

CREATE INDEX idx_paystack_settings_organization_id ON paystack_settings(organization_id);
CREATE INDEX idx_paystack_settings_is_active ON paystack_settings(is_active) WHERE is_active = true;

COMMENT ON TABLE paystack_settings IS 'Payment gateway configuration (keys should be encrypted)';

-- TABLE 19: SYSTEM_SETTINGS
CREATE TABLE IF NOT EXISTS system_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Setting Details
    key TEXT NOT NULL UNIQUE,
    value JSONB NOT NULL,
    data_type TEXT DEFAULT 'json' CHECK (data_type IN ('string', 'number', 'boolean', 'json', 'array')),
    
    -- Metadata
    description TEXT,
    category TEXT,
    is_public BOOLEAN DEFAULT false,
    is_editable BOOLEAN DEFAULT true,
    
    -- Audit
    updated_by UUID,
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_system_settings_key ON system_settings(key);
CREATE INDEX idx_system_settings_category ON system_settings(category) WHERE category IS NOT NULL;

COMMENT ON TABLE system_settings IS 'Platform-wide configuration settings';

-- =====================================================
-- SECURITY & AUTHENTICATION TABLES
-- =====================================================

-- TABLE 20: PHONE_VERIFICATIONS (OTP Management)
CREATE TABLE IF NOT EXISTS phone_verifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Phone Details
    phone TEXT NOT NULL,
    
    -- OTP Details
    pin_id TEXT, -- Termii PIN ID
    otp_code TEXT, -- For fallback/testing
    otp_hash TEXT, -- Hashed OTP for security
    
    -- Purpose
    purpose TEXT NOT NULL CHECK (purpose IN ('registration', 'login', 'password_reset', 'transaction', 'verification')),
    
    -- Status
    is_verified BOOLEAN DEFAULT false,
    attempts INTEGER DEFAULT 0,
    max_attempts INTEGER DEFAULT 3,
    
    -- Expiry
    expires_at TIMESTAMPTZ NOT NULL,
    verified_at TIMESTAMPTZ,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_phone_verifications_phone ON phone_verifications(phone, created_at DESC);
CREATE INDEX idx_phone_verifications_pin_id ON phone_verifications(pin_id) WHERE pin_id IS NOT NULL;
CREATE INDEX idx_phone_verifications_expires_at ON phone_verifications(expires_at) WHERE is_verified = false;

COMMENT ON TABLE phone_verifications IS 'OTP management for phone number verification';

-- TABLE 21: MEMBER_PINS
CREATE TABLE IF NOT EXISTS member_pins (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    
    -- PIN Security
    pin_hash TEXT NOT NULL,
    pin_salt TEXT NOT NULL,
    pin_attempts INTEGER DEFAULT 0,
    max_attempts INTEGER DEFAULT 3,
    locked_until TIMESTAMPTZ,
    
    -- PIN History (for preventing reuse)
    pin_history JSONB DEFAULT '[]'::jsonb,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    last_used_at TIMESTAMPTZ,
    
    UNIQUE(member_id)
);

CREATE INDEX idx_member_pins_member_id ON member_pins(member_id);

COMMENT ON TABLE member_pins IS 'Transaction PIN security for members';

-- TABLE 22: LOGIN_HISTORY
CREATE TABLE IF NOT EXISTS login_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- User Information
    user_id UUID,
    user_type TEXT NOT NULL CHECK (user_type IN ('member', 'staff', 'admin', 'super_admin')),
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    
    -- Login Details
    login_method TEXT CHECK (login_method IN ('password', 'otp', 'magic_link', 'sso')),
    login_status TEXT NOT NULL CHECK (login_status IN ('success', 'failed', 'blocked')),
    failure_reason TEXT,
    
    -- Device & Location
    ip_address INET,
    user_agent TEXT,
    device_type TEXT,
    browser TEXT,
    os TEXT,
    location TEXT,
    
    -- Session
    session_id TEXT,
    session_duration INTEGER, -- in seconds
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    logout_at TIMESTAMPTZ
);

CREATE INDEX idx_login_history_user_id ON login_history(user_id, created_at DESC) WHERE user_id IS NOT NULL;
CREATE INDEX idx_login_history_organization_id ON login_history(organization_id, created_at DESC) WHERE organization_id IS NOT NULL;
CREATE INDEX idx_login_history_email ON login_history(email, created_at DESC);
CREATE INDEX idx_login_history_ip_address ON login_history(ip_address) WHERE ip_address IS NOT NULL;
CREATE INDEX idx_login_history_failed ON login_history(email, created_at DESC) WHERE login_status = 'failed';

COMMENT ON TABLE login_history IS 'Comprehensive login tracking for security and auditing';

-- =====================================================
-- NOTIFICATION & COMMUNICATION TABLES
-- =====================================================

-- TABLE 23: NOTIFICATIONS
CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    member_id UUID REFERENCES members(id) ON DELETE CASCADE,
    
    -- Notification Details
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    notification_type TEXT NOT NULL,
    
    -- Category
    category TEXT CHECK (category IN ('info', 'success', 'warning', 'error', 'alert')),
    priority TEXT DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
    
    -- Related Entity
    related_entity_type TEXT,
    related_entity_id UUID,
    
    -- Action
    action_url TEXT,
    action_label TEXT,
    
    -- Status
    is_read BOOLEAN DEFAULT false,
    read_at TIMESTAMPTZ,
    
    -- Delivery
    channels JSONB DEFAULT '["app"]'::jsonb, -- ['app', 'email', 'sms']
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    expires_at TIMESTAMPTZ
);

CREATE INDEX idx_notifications_organization_id ON notifications(organization_id, created_at DESC) WHERE organization_id IS NOT NULL;
CREATE INDEX idx_notifications_user_id ON notifications(user_id, created_at DESC) WHERE user_id IS NOT NULL;
CREATE INDEX idx_notifications_member_id ON notifications(member_id, created_at DESC) WHERE member_id IS NOT NULL;
CREATE INDEX idx_notifications_is_read ON notifications(is_read, created_at DESC);
CREATE INDEX idx_notifications_notification_type ON notifications(notification_type);
CREATE INDEX idx_notifications_priority ON notifications(priority) WHERE priority IN ('high', 'urgent');

COMMENT ON TABLE notifications IS 'In-app notification system with multi-channel support';

-- TABLE 24: BROADCAST_MESSAGES
CREATE TABLE IF NOT EXISTS broadcast_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Message Details
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    message_type TEXT DEFAULT 'info' CHECK (message_type IN ('info', 'announcement', 'alert', 'promotion')),
    
    -- Recipients
    recipients TEXT NOT NULL, -- 'all', 'members', 'staff', or specific IDs
    recipient_filter JSONB DEFAULT '{}'::jsonb,
    
    -- Delivery Channels
    channels JSONB DEFAULT '["app"]'::jsonb, -- ['app', 'email', 'sms']
    
    -- Scheduling
    scheduled_at TIMESTAMPTZ,
    sent_at TIMESTAMPTZ,
    
    -- Status
    status TEXT DEFAULT 'draft' CHECK (status IN ('draft', 'scheduled', 'sending', 'sent', 'failed')),
    
    -- Statistics
    total_recipients INTEGER DEFAULT 0,
    delivered_count INTEGER DEFAULT 0,
    failed_count INTEGER DEFAULT 0,
    
    -- Sender Information
    created_by UUID,
    created_by_name TEXT,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_broadcast_messages_organization_id ON broadcast_messages(organization_id, created_at DESC) WHERE organization_id IS NOT NULL;
CREATE INDEX idx_broadcast_messages_status ON broadcast_messages(status, scheduled_at);
CREATE INDEX idx_broadcast_messages_scheduled ON broadcast_messages(scheduled_at) WHERE status = 'scheduled';

COMMENT ON TABLE broadcast_messages IS 'Broadcast messaging system with scheduling';

-- TABLE 25: SMS_LOGS
CREATE TABLE IF NOT EXISTS sms_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
    member_id UUID REFERENCES members(id) ON DELETE SET NULL,
    
    -- SMS Details
    phone TEXT NOT NULL,
    message TEXT NOT NULL,
    
    -- Purpose
    purpose TEXT,
    sms_type TEXT CHECK (sms_type IN ('otp', 'notification', 'alert', 'reminder', 'marketing', 'transactional')),
    
    -- Provider Details (Termii)
    provider TEXT DEFAULT 'termii',
    message_id TEXT,
    
    -- Status
    status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'delivered', 'failed', 'rejected')),
    failure_reason TEXT,
    
    -- Cost
    units_used NUMERIC(10, 2),
    cost NUMERIC(10, 2),
    
    -- Delivery
    sent_at TIMESTAMPTZ,
    delivered_at TIMESTAMPTZ,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_sms_logs_organization_id ON sms_logs(organization_id, created_at DESC) WHERE organization_id IS NOT NULL;
CREATE INDEX idx_sms_logs_member_id ON sms_logs(member_id, created_at DESC) WHERE member_id IS NOT NULL;
CREATE INDEX idx_sms_logs_phone ON sms_logs(phone, created_at DESC);
CREATE INDEX idx_sms_logs_status ON sms_logs(status, created_at DESC);
CREATE INDEX idx_sms_logs_message_id ON sms_logs(message_id) WHERE message_id IS NOT NULL;

COMMENT ON TABLE sms_logs IS 'SMS delivery tracking and audit trail';

-- TABLE 26: EMAIL_LOGS
CREATE TABLE IF NOT EXISTS email_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
    member_id UUID REFERENCES members(id) ON DELETE SET NULL,
    
    -- Email Details
    to_email TEXT NOT NULL,
    from_email TEXT,
    subject TEXT NOT NULL,
    
    -- Purpose
    purpose TEXT,
    email_type TEXT CHECK (email_type IN ('verification', 'notification', 'alert', 'reminder', 'statement', 'report', 'marketing')),
    
    -- Template
    template_name TEXT,
    template_data JSONB,
    
    -- Provider Details (Resend)
    provider TEXT DEFAULT 'resend',
    message_id TEXT,
    
    -- Status
    status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'delivered', 'opened', 'clicked', 'bounced', 'failed')),
    failure_reason TEXT,
    
    -- Tracking
    opened_at TIMESTAMPTZ,
    clicked_at TIMESTAMPTZ,
    bounced_at TIMESTAMPTZ,
    
    -- Delivery
    sent_at TIMESTAMPTZ,
    delivered_at TIMESTAMPTZ,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_email_logs_organization_id ON email_logs(organization_id, created_at DESC) WHERE organization_id IS NOT NULL;
CREATE INDEX idx_email_logs_member_id ON email_logs(member_id, created_at DESC) WHERE member_id IS NOT NULL;
CREATE INDEX idx_email_logs_to_email ON email_logs(to_email, created_at DESC);
CREATE INDEX idx_email_logs_status ON email_logs(status, created_at DESC);
CREATE INDEX idx_email_logs_message_id ON email_logs(message_id) WHERE message_id IS NOT NULL;

COMMENT ON TABLE email_logs IS 'Email delivery tracking with open and click tracking';

-- =====================================================
-- AUDIT & LOGGING TABLES
-- =====================================================

-- TABLE 27: STAFF_ACTIVITY_LOGS
CREATE TABLE IF NOT EXISTS staff_activity_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Staff Information
    staff_id UUID,
    staff_name TEXT NOT NULL,
    staff_email TEXT,
    staff_role TEXT NOT NULL,
    
    -- Action Details
    action TEXT NOT NULL,
    action_category TEXT NOT NULL CHECK (action_category IN (
        'member_management', 'loan_management', 'transaction', 
        'settings', 'user_management', 'reports', 'authentication'
    )),
    
    -- Target Entity
    target_type TEXT,
    target_id UUID,
    target_name TEXT,
    
    -- Changes
    before_data JSONB,
    after_data JSONB,
    changes JSONB,
    
    -- Additional Information
    details JSONB DEFAULT '{}'::jsonb,
    
    -- Request Information
    ip_address INET,
    user_agent TEXT,
    session_id TEXT,
    
    -- Platform Level Actions
    is_platform_level BOOLEAN DEFAULT false,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_staff_activity_logs_organization_id ON staff_activity_logs(organization_id, created_at DESC) WHERE organization_id IS NOT NULL;
CREATE INDEX idx_staff_activity_logs_staff_id ON staff_activity_logs(staff_id, created_at DESC) WHERE staff_id IS NOT NULL;
CREATE INDEX idx_staff_activity_logs_action_category ON staff_activity_logs(action_category, created_at DESC);
CREATE INDEX idx_staff_activity_logs_target ON staff_activity_logs(target_type, target_id) WHERE target_id IS NOT NULL;
CREATE INDEX idx_staff_activity_logs_created_at ON staff_activity_logs(created_at DESC);

COMMENT ON TABLE staff_activity_logs IS 'Comprehensive audit trail for staff actions';

-- TABLE 28: SYSTEM_LOGS
CREATE TABLE IF NOT EXISTS system_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Log Details
    log_level TEXT NOT NULL CHECK (log_level IN ('debug', 'info', 'warning', 'error', 'critical')),
    action_type TEXT NOT NULL,
    message TEXT NOT NULL,
    
    -- Actor
    actor_id UUID,
    actor_type TEXT,
    actor_role TEXT,
    
    -- Resource Information
    resource_type TEXT,
    resource_id UUID,
    
    -- Changes
    changes JSONB,
    metadata JSONB DEFAULT '{}'::jsonb,
    
    -- Request Information
    ip_address INET,
    user_agent TEXT,
    
    -- Error Details (if applicable)
    error_code TEXT,
    error_message TEXT,
    stack_trace TEXT,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_system_logs_organization_id ON system_logs(organization_id, created_at DESC) WHERE organization_id IS NOT NULL;
CREATE INDEX idx_system_logs_log_level ON system_logs(log_level, created_at DESC);
CREATE INDEX idx_system_logs_action_type ON system_logs(action_type, created_at DESC);
CREATE INDEX idx_system_logs_actor_id ON system_logs(actor_id, created_at DESC) WHERE actor_id IS NOT NULL;
CREATE INDEX idx_system_logs_errors ON system_logs(created_at DESC) WHERE log_level IN ('error', 'critical');

COMMENT ON TABLE system_logs IS 'System-wide activity and error logs';

-- =====================================================
-- FINANCIAL TRACKING TABLES
-- =====================================================

-- TABLE 29: SUBSCRIPTION_PAYMENTS
CREATE TABLE IF NOT EXISTS subscription_payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Payment Details
    amount NUMERIC(15, 2) NOT NULL CHECK (amount > 0),
    currency TEXT DEFAULT 'NGN',
    
    -- Subscription Info
    subscription_plan TEXT NOT NULL,
    billing_period_start DATE NOT NULL,
    billing_period_end DATE NOT NULL,
    
    -- Payment Method
    payment_method TEXT NOT NULL,
    payment_reference TEXT UNIQUE,
    transaction_reference TEXT,
    
    -- Payment Gateway (Paystack)
    gateway TEXT DEFAULT 'paystack',
    gateway_reference TEXT,
    gateway_response JSONB,
    
    -- Status
    status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'successful', 'failed', 'refunded', 'cancelled')),
    failure_reason TEXT,
    
    -- Receipt
    receipt_number TEXT,
    invoice_url TEXT,
    receipt_url TEXT,
    
    -- Timestamps
    paid_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_subscription_payments_organization_id ON subscription_payments(organization_id, created_at DESC);
CREATE INDEX idx_subscription_payments_status ON subscription_payments(status, created_at DESC);
CREATE INDEX idx_subscription_payments_payment_reference ON subscription_payments(payment_reference) WHERE payment_reference IS NOT NULL;
CREATE INDEX idx_subscription_payments_billing_period ON subscription_payments(billing_period_start, billing_period_end);

COMMENT ON TABLE subscription_payments IS 'Subscription payment history and tracking';

-- TABLE 30: WITHDRAWAL_REQUESTS
CREATE TABLE IF NOT EXISTS withdrawal_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Withdrawal Details
    amount NUMERIC(15, 2) NOT NULL CHECK (amount > 0),
    withdrawal_type TEXT DEFAULT 'wallet' CHECK (withdrawal_type IN ('wallet', 'savings', 'shares', 'dividend')),
    
    -- Banking Information
    bank_account_number TEXT NOT NULL,
    bank_account_name TEXT NOT NULL,
    bank_code TEXT NOT NULL,
    bank_name TEXT,
    
    -- Fees
    processing_fee NUMERIC(15, 2) DEFAULT 0,
    net_amount NUMERIC(15, 2) NOT NULL,
    
    -- Status
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'processing', 'completed', 'failed', 'cancelled')),
    rejection_reason TEXT,
    failure_reason TEXT,
    
    -- Processing Information
    reviewed_by UUID,
    reviewed_at TIMESTAMPTZ,
    processed_by UUID,
    processed_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    
    -- Payment Reference
    payment_reference TEXT,
    transaction_id UUID REFERENCES transactions(id) ON DELETE SET NULL,
    
    -- Notes
    member_notes TEXT,
    admin_notes TEXT,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_withdrawal_requests_member_id ON withdrawal_requests(member_id, created_at DESC);
CREATE INDEX idx_withdrawal_requests_organization_id ON withdrawal_requests(organization_id, created_at DESC);
CREATE INDEX idx_withdrawal_requests_status ON withdrawal_requests(organization_id, status);
CREATE INDEX idx_withdrawal_requests_pending ON withdrawal_requests(organization_id) WHERE status = 'pending';

COMMENT ON TABLE withdrawal_requests IS 'Member withdrawal requests with approval workflow';

-- TABLE 31: MEMBER_DOCUMENTS
CREATE TABLE IF NOT EXISTS member_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Document Details
    document_type TEXT NOT NULL CHECK (document_type IN (
        'id_card', 'passport', 'drivers_license', 'utility_bill', 
        'bank_statement', 'passport_photo', 'signature', 'other'
    )),
    document_name TEXT NOT NULL,
    file_url TEXT NOT NULL,
    file_size INTEGER, -- in bytes
    file_type TEXT,
    
    -- Verification
    is_verified BOOLEAN DEFAULT false,
    verified_by UUID,
    verified_at TIMESTAMPTZ,
    verification_notes TEXT,
    
    -- Status
    status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'expired')),
    
    -- Metadata
    uploaded_by UUID,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    expires_at TIMESTAMPTZ
);

CREATE INDEX idx_member_documents_member_id ON member_documents(member_id);
CREATE INDEX idx_member_documents_organization_id ON member_documents(organization_id);
CREATE INDEX idx_member_documents_document_type ON member_documents(document_type);
CREATE INDEX idx_member_documents_status ON member_documents(status);

COMMENT ON TABLE member_documents IS 'Document uploads for KYC and verification';

-- =====================================================
-- TRIGGERS FOR UPDATED_AT
-- =====================================================

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply triggers to all tables with updated_at column
DO $$
DECLARE
    t TEXT;
BEGIN
    FOR t IN 
        SELECT table_name 
        FROM information_schema.columns 
        WHERE column_name = 'updated_at' 
        AND table_schema = 'public'
    LOOP
        EXECUTE format('
            DROP TRIGGER IF EXISTS update_%I_updated_at ON %I;
            CREATE TRIGGER update_%I_updated_at 
            BEFORE UPDATE ON %I
            FOR EACH ROW 
            EXECUTE FUNCTION update_updated_at_column();
        ', t, t, t, t);
    END LOOP;
END$$;

-- =====================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- =====================================================

-- Enable RLS on all multi-tenant tables
ALTER TABLE members ENABLE ROW LEVEL SECURITY;
ALTER TABLE member_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE loans ENABLE ROW LEVEL SECURITY;
ALTER TABLE repayments ENABLE ROW LEVEL SECURITY;
ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE contributions ENABLE ROW LEVEL SECURITY;
ALTER TABLE savings_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE cooperative_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE service_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

-- Example RLS Policies (Members can view their own data)
CREATE POLICY "Members can view own data"
    ON members FOR SELECT
    USING (
        auth.uid() = user_id
        OR
        auth.uid() IN (
            SELECT user_id FROM cooperative_users 
            WHERE organization_id = members.organization_id
            AND status = 'active'
        )
    );

CREATE POLICY "Staff can view org members"
    ON members FOR SELECT
    USING (
        auth.uid() IN (
            SELECT user_id FROM cooperative_users 
            WHERE organization_id = members.organization_id
            AND status = 'active'
        )
    );

-- Similar policies should be created for all multi-tenant tables

-- =====================================================
-- INITIAL DATA
-- =====================================================

-- Insert default system settings
INSERT INTO system_settings (key, value, description, category) VALUES
    ('app_name', '"TCSystem"', 'Application name', 'general'),
    ('app_version', '"2.0.0"', 'Application version', 'general'),
    ('maintenance_mode', 'false', 'Maintenance mode flag', 'system'),
    ('max_loan_amount', '10000000', 'Maximum loan amount in NGN', 'limits'),
    ('min_membership_period', '3', 'Minimum membership period in months', 'rules'),
    ('default_interest_rate', '5.0', 'Default interest rate percentage', 'finance')
ON CONFLICT (key) DO NOTHING;

-- =====================================================
-- HELPFUL VIEWS
-- =====================================================

-- Member Financial Summary View
CREATE OR REPLACE VIEW member_financial_summary AS
SELECT 
    m.id,
    m.organization_id,
    m.member_id,
    m.full_name,
    m.email,
    m.status,
    COALESCE(mw.balance, 0) as wallet_balance,
    COALESCE(mw.savings_balance, 0) as savings_balance,
    COALESCE(mw.shares_balance, 0) as shares_balance,
    COALESCE(SUM(CASE WHEN l.status IN ('approved', 'disbursed', 'active') THEN l.balance ELSE 0 END), 0) as total_loan_balance,
    COALESCE(SUM(c.amount), 0) as total_contributions,
    COUNT(DISTINCT l.id) as total_loans,
    COUNT(DISTINCT CASE WHEN l.status = 'active' THEN l.id END) as active_loans
FROM members m
LEFT JOIN member_wallets mw ON mw.member_id = m.id
LEFT JOIN loans l ON l.member_id = m.id
LEFT JOIN contributions c ON c.member_id = m.id
GROUP BY m.id, m.organization_id, m.member_id, m.full_name, m.email, m.status, mw.balance, mw.savings_balance, mw.shares_balance;

COMMENT ON VIEW member_financial_summary IS 'Aggregated financial summary per member';

-- Organization Financial Summary View
CREATE OR REPLACE VIEW organization_financial_summary AS
SELECT 
    o.id,
    o.cooperative_id,
    o.name,
    o.subscription_status,
    COUNT(DISTINCT m.id) as total_members,
    COUNT(DISTINCT CASE WHEN m.status = 'active' THEN m.id END) as active_members,
    COALESCE(cw.balance, 0) as cooperative_balance,
    COALESCE(cw.outstanding_loans, 0) as outstanding_loans,
    COALESCE(SUM(mw.balance), 0) as total_member_balances,
    COALESCE(SUM(l.balance), 0) as total_loan_balances,
    COUNT(DISTINCT l.id) as total_loans,
    COUNT(DISTINCT CASE WHEN l.status = 'active' THEN l.id END) as active_loans
FROM organizations o
LEFT JOIN members m ON m.organization_id = o.id AND m.deleted_at IS NULL
LEFT JOIN cooperative_wallets cw ON cw.organization_id = o.id
LEFT JOIN member_wallets mw ON mw.organization_id = o.id
LEFT JOIN loans l ON l.organization_id = o.id
WHERE o.deleted_at IS NULL
GROUP BY o.id, o.cooperative_id, o.name, o.subscription_status, cw.balance, cw.outstanding_loans;

COMMENT ON VIEW organization_financial_summary IS 'Aggregated financial summary per organization';

-- =====================================================
-- SCHEMA COMPLETE
-- =====================================================

-- Version tracking
INSERT INTO system_settings (key, value, description) VALUES
    ('schema_version', '"2.0.0"', 'Database schema version'),
    ('schema_updated_at', to_jsonb(NOW()), 'Last schema update timestamp')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
