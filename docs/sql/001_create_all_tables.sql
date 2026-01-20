-- TCSystem (CoopEasy) Complete Database Schema
-- Comprehensive SQL statements for Supabase PostgreSQL
-- Version: 1.0.0
-- Created: 2026-01-18

-- =====================================================
-- TABLE 1: ORGANIZATIONS (Cooperatives)
-- =====================================================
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
    subscription_plan TEXT CHECK (subscription_plan IN ('3_months', '6_months', '1_year')),
    subscription_status TEXT NOT NULL DEFAULT 'trial' CHECK (subscription_status IN ('trial', 'active', 'expired', 'paused', 'suspended')),
    subscription_start_date TIMESTAMPTZ,
    subscription_end_date TIMESTAMPTZ,
    
    -- Organization Status
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'paused', 'suspended', 'rejected')),
    
    -- Notification Settings
    notification_email TEXT,
    notification_phone TEXT,
    email_alerts_enabled BOOLEAN DEFAULT true,
    sms_alerts_enabled BOOLEAN DEFAULT true,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_organizations_cooperative_id ON organizations(cooperative_id);
CREATE INDEX idx_organizations_slug ON organizations(slug);
CREATE INDEX idx_organizations_status ON organizations(status);
CREATE INDEX idx_organizations_subscription_status ON organizations(subscription_status);

-- =====================================================
-- TABLE 2: MEMBERS
-- =====================================================
CREATE TABLE IF NOT EXISTS members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    member_id TEXT NOT NULL, -- e.g., MEM123456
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
    
    -- Authentication
    password_hash TEXT,
    password_changed BOOLEAN DEFAULT false,
    login_attempts INTEGER DEFAULT 0,
    locked_until TIMESTAMPTZ,
    last_login TIMESTAMPTZ,
    
    -- Banking Information
    bank_account_number TEXT,
    bank_account_name TEXT,
    bank_code TEXT,
    virtual_account_number TEXT,
    virtual_account_bank TEXT,
    virtual_account_name TEXT,
    
    -- Membership Status
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'active', 'inactive', 'suspended', 'rejected')),
    join_date TIMESTAMPTZ,
    date_joined TIMESTAMPTZ,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    UNIQUE(organization_id, member_id),
    UNIQUE(organization_id, email)
);

CREATE INDEX idx_members_organization_id ON members(organization_id);
CREATE INDEX idx_members_member_id ON members(member_id);
CREATE INDEX idx_members_email ON members(email);
CREATE INDEX idx_members_status ON members(status);
CREATE INDEX idx_members_user_id ON members(user_id);

-- =====================================================
-- TABLE 3: MEMBER_WALLETS
-- =====================================================
CREATE TABLE IF NOT EXISTS member_wallets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Wallet Balances
    balance NUMERIC(15, 2) DEFAULT 0 CHECK (balance >= 0),
    total_deposits NUMERIC(15, 2) DEFAULT 0,
    total_withdrawals NUMERIC(15, 2) DEFAULT 0,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    UNIQUE(member_id, organization_id)
);

CREATE INDEX idx_member_wallets_member_id ON member_wallets(member_id);
CREATE INDEX idx_member_wallets_organization_id ON member_wallets(organization_id);

-- =====================================================
-- TABLE 4: COOPERATIVE_WALLETS
-- =====================================================
CREATE TABLE IF NOT EXISTS cooperative_wallets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Wallet Balances
    balance NUMERIC(15, 2) DEFAULT 0,
    total_loans_disbursed NUMERIC(15, 2) DEFAULT 0,
    total_repayments_received NUMERIC(15, 2) DEFAULT 0,
    total_deposits NUMERIC(15, 2) DEFAULT 0,
    total_withdrawals NUMERIC(15, 2) DEFAULT 0,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    UNIQUE(organization_id)
);

CREATE INDEX idx_cooperative_wallets_organization_id ON cooperative_wallets(organization_id);

-- =====================================================
-- TABLE 5: LOAN_TYPES
-- =====================================================
CREATE TABLE IF NOT EXISTS loan_types (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Loan Type Details
    name TEXT NOT NULL,
    code TEXT,
    description TEXT,
    
    -- Loan Parameters
    interest_rate NUMERIC(5, 2) NOT NULL, -- Percentage
    min_amount NUMERIC(15, 2) NOT NULL,
    max_amount NUMERIC(15, 2) NOT NULL,
    min_duration_months INTEGER NOT NULL,
    max_duration_months INTEGER NOT NULL,
    
    -- Approval Settings
    requires_approval BOOLEAN DEFAULT true,
    auto_approve_limit NUMERIC(15, 2),
    
    -- Status
    status TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_loan_types_organization_id ON loan_types(organization_id);
CREATE INDEX idx_loan_types_status ON loan_types(status);

-- =====================================================
-- TABLE 6: LOANS
-- =====================================================
CREATE TABLE IF NOT EXISTS loans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    loan_type_id UUID REFERENCES loan_types(id) ON DELETE SET NULL,
    
    -- Loan Amount Details
    loan_amount NUMERIC(15, 2) NOT NULL,
    interest_rate NUMERIC(5, 2) NOT NULL,
    duration_months INTEGER NOT NULL,
    total_amount NUMERIC(15, 2) NOT NULL, -- Principal + Interest
    monthly_payment NUMERIC(15, 2) NOT NULL,
    balance NUMERIC(15, 2) NOT NULL,
    amount_paid NUMERIC(15, 2) DEFAULT 0,
    
    -- Loan Purpose
    purpose TEXT,
    additional_notes TEXT,
    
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
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'disbursed', 'active', 'completed', 'defaulted')),
    rejection_reason TEXT,
    
    -- Important Dates
    application_date TIMESTAMPTZ NOT NULL,
    approval_date TIMESTAMPTZ,
    disbursement_date TIMESTAMPTZ,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_loans_organization_id ON loans(organization_id);
CREATE INDEX idx_loans_member_id ON loans(member_id);
CREATE INDEX idx_loans_loan_type_id ON loans(loan_type_id);
CREATE INDEX idx_loans_status ON loans(status);
CREATE INDEX idx_loans_application_date ON loans(application_date);

-- =====================================================
-- TABLE 7: REPAYMENTS (Loan Repayments)
-- =====================================================
CREATE TABLE IF NOT EXISTS repayments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    loan_id UUID NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Repayment Details
    amount NUMERIC(15, 2) NOT NULL,
    payment_date TIMESTAMPTZ NOT NULL,
    payment_method TEXT,
    reference_number TEXT,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_repayments_loan_id ON repayments(loan_id);
CREATE INDEX idx_repayments_organization_id ON repayments(organization_id);
CREATE INDEX idx_repayments_payment_date ON repayments(payment_date);

-- =====================================================
-- TABLE 8: TRANSACTIONS
-- =====================================================
CREATE TABLE IF NOT EXISTS transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    member_id UUID REFERENCES members(id) ON DELETE CASCADE,
    loan_id UUID REFERENCES loans(id) ON DELETE SET NULL,
    wallet_id UUID, -- Can reference member_wallets or cooperative_wallets
    
    -- Transaction Details
    transaction_type TEXT NOT NULL CHECK (transaction_type IN (
        'deposit', 'withdrawal', 'transfer', 'repayment', 'fee', 
        'loan_disbursement', 'loan_repayment', 'contribution'
    )),
    amount NUMERIC(15, 2) NOT NULL,
    
    -- Balance Tracking
    balance_before NUMERIC(15, 2),
    balance_after NUMERIC(15, 2),
    
    -- Transaction Status
    status TEXT DEFAULT 'completed' CHECK (status IN ('pending', 'completed', 'failed', 'reversed')),
    
    -- Payment Details
    payment_method TEXT,
    reference_number TEXT,
    description TEXT,
    
    -- Additional Information
    metadata JSONB,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_transactions_organization_id ON transactions(organization_id);
CREATE INDEX idx_transactions_member_id ON transactions(member_id);
CREATE INDEX idx_transactions_loan_id ON transactions(loan_id);
CREATE INDEX idx_transactions_transaction_type ON transactions(transaction_type);
CREATE INDEX idx_transactions_status ON transactions(status);
CREATE INDEX idx_transactions_created_at ON transactions(created_at);

-- =====================================================
-- TABLE 9: CONTRIBUTIONS
-- =====================================================
CREATE TABLE IF NOT EXISTS contributions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    
    -- Contribution Details
    amount NUMERIC(15, 2) NOT NULL,
    contribution_type TEXT NOT NULL CHECK (contribution_type IN ('savings', 'shares', 'entrance_fee', 'other')),
    description TEXT,
    
    -- Payment Information
    contribution_date TIMESTAMPTZ NOT NULL,
    payment_method TEXT,
    reference_number TEXT,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_contributions_organization_id ON contributions(organization_id);
CREATE INDEX idx_contributions_member_id ON contributions(member_id);
CREATE INDEX idx_contributions_contribution_type ON contributions(contribution_type);
CREATE INDEX idx_contributions_contribution_date ON contributions(contribution_date);

-- =====================================================
-- TABLE 10: SAVINGS_PLANS
-- =====================================================
CREATE TABLE IF NOT EXISTS savings_plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Plan Details
    plan_name TEXT NOT NULL,
    target_amount NUMERIC(15, 2) NOT NULL,
    current_amount NUMERIC(15, 2) DEFAULT 0,
    withdrawal_date DATE,
    
    -- Auto Debit Settings
    auto_debit_enabled BOOLEAN DEFAULT false,
    auto_debit_amount NUMERIC(15, 2),
    auto_debit_frequency TEXT CHECK (auto_debit_frequency IN ('daily', 'weekly', 'monthly', 'yearly')),
    
    -- Status
    status TEXT DEFAULT 'active' CHECK (status IN ('active', 'completed', 'cancelled')),
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_savings_plans_member_id ON savings_plans(member_id);
CREATE INDEX idx_savings_plans_organization_id ON savings_plans(organization_id);
CREATE INDEX idx_savings_plans_status ON savings_plans(status);

-- =====================================================
-- TABLE 11: COOPERATIVE_SERVICES
-- =====================================================
CREATE TABLE IF NOT EXISTS cooperative_services (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Service Details
    service_name TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT,
    
    -- Pricing
    price NUMERIC(15, 2),
    interest_rate NUMERIC(5, 2),
    min_amount NUMERIC(15, 2),
    max_amount NUMERIC(15, 2),
    repayment_period_months INTEGER,
    
    -- Service Information
    image_url TEXT,
    eligibility_rules TEXT,
    application_instructions TEXT,
    required_documents JSONB,
    
    -- Approval Settings
    requires_approval BOOLEAN DEFAULT true,
    auto_approve_limit NUMERIC(15, 2),
    
    -- Status
    status TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_cooperative_services_organization_id ON cooperative_services(organization_id);
CREATE INDEX idx_cooperative_services_category ON cooperative_services(category);
CREATE INDEX idx_cooperative_services_status ON cooperative_services(status);

-- =====================================================
-- TABLE 12: SERVICE_APPLICATIONS
-- =====================================================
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
    
    -- Status
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    rejection_reason TEXT,
    
    -- Approval Information
    application_date TIMESTAMPTZ NOT NULL,
    approved_at TIMESTAMPTZ,
    approved_by UUID,
    reviewed_at TIMESTAMPTZ,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_service_applications_service_id ON service_applications(service_id);
CREATE INDEX idx_service_applications_member_id ON service_applications(member_id);
CREATE INDEX idx_service_applications_organization_id ON service_applications(organization_id);
CREATE INDEX idx_service_applications_status ON service_applications(status);

-- =====================================================
-- TABLE 13: ORGANIZATION_ADMINS
-- =====================================================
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
CREATE INDEX idx_organization_admins_user_id ON organization_admins(user_id);
CREATE INDEX idx_organization_admins_email ON organization_admins(email);
CREATE INDEX idx_organization_admins_status ON organization_admins(status);

-- =====================================================
-- TABLE 14: COOPERATIVE_USERS (Staff)
-- =====================================================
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
    role TEXT NOT NULL CHECK (role IN ('admin', 'loan_officer', 'auditor', 'account_officer', 'cashier')),
    permissions JSONB,
    
    -- Status
    status TEXT DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'inactive')),
    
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
CREATE INDEX idx_cooperative_users_user_id ON cooperative_users(user_id);
CREATE INDEX idx_cooperative_users_member_id ON cooperative_users(member_id);
CREATE INDEX idx_cooperative_users_role ON cooperative_users(role);
CREATE INDEX idx_cooperative_users_status ON cooperative_users(status);

-- =====================================================
-- TABLE 15: SUPER_ADMINS (Platform Administrators)
-- =====================================================
CREATE TABLE IF NOT EXISTS super_admins (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    
    -- Admin Details
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    phone TEXT,
    
    -- Role
    role TEXT NOT NULL CHECK (role IN ('registration_handler', 'approval_handler', 'support_handler', 'manager', 'super_admin')),
    
    -- Assigned Cooperatives
    assigned_cooperatives JSONB,
    
    -- Status
    status TEXT DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'inactive')),
    
    -- Login Tracking
    last_login TIMESTAMPTZ,
    login_count INTEGER DEFAULT 0,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_super_admins_user_id ON super_admins(user_id);
CREATE INDEX idx_super_admins_email ON super_admins(email);
CREATE INDEX idx_super_admins_role ON super_admins(role);
CREATE INDEX idx_super_admins_status ON super_admins(status);

-- =====================================================
-- TABLE 16: COOPEASY_ADMINS (Platform Staff)
-- =====================================================
CREATE TABLE IF NOT EXISTS coopeasy_admins (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    
    -- Admin Details
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    phone TEXT,
    
    -- Role
    role TEXT NOT NULL,
    
    -- Status
    status TEXT DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'inactive')),
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_coopeasy_admins_user_id ON coopeasy_admins(user_id);
CREATE INDEX idx_coopeasy_admins_email ON coopeasy_admins(email);
CREATE INDEX idx_coopeasy_admins_status ON coopeasy_admins(status);

-- =====================================================
-- TABLE 17: CUSTOM_MEMBER_FIELDS
-- =====================================================
CREATE TABLE IF NOT EXISTS custom_member_fields (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Field Configuration
    field_name TEXT NOT NULL,
    field_type TEXT NOT NULL CHECK (field_type IN ('text', 'email', 'phone', 'date', 'number', 'select', 'textarea', 'checkbox')),
    field_label TEXT NOT NULL,
    is_required BOOLEAN DEFAULT false,
    
    -- Field Options (for select, radio, checkbox)
    options JSONB,
    
    -- Display Settings
    placeholder TEXT,
    display_order INTEGER DEFAULT 0,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_custom_member_fields_organization_id ON custom_member_fields(organization_id);
CREATE INDEX idx_custom_member_fields_display_order ON custom_member_fields(display_order);

-- =====================================================
-- TABLE 18: NOTIFICATIONS
-- =====================================================
CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    member_id UUID REFERENCES members(id) ON DELETE CASCADE,
    
    -- Notification Details
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    notification_type TEXT NOT NULL,
    
    -- Related Entity
    related_entity_type TEXT,
    related_entity_id UUID,
    
    -- Status
    is_read BOOLEAN DEFAULT false,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_notifications_organization_id ON notifications(organization_id);
CREATE INDEX idx_notifications_user_id ON notifications(user_id);
CREATE INDEX idx_notifications_member_id ON notifications(member_id);
CREATE INDEX idx_notifications_is_read ON notifications(is_read);
CREATE INDEX idx_notifications_notification_type ON notifications(notification_type);
CREATE INDEX idx_notifications_created_at ON notifications(created_at);

-- =====================================================
-- TABLE 19: BROADCAST_MESSAGES
-- =====================================================
CREATE TABLE IF NOT EXISTS broadcast_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Message Details
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    recipients TEXT NOT NULL, -- 'all', 'members', 'staff', or specific IDs
    
    -- Sender Information
    created_by UUID,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    sent_at TIMESTAMPTZ
);

CREATE INDEX idx_broadcast_messages_organization_id ON broadcast_messages(organization_id);
CREATE INDEX idx_broadcast_messages_created_at ON broadcast_messages(created_at);

-- =====================================================
-- TABLE 20: PAYSTACK_SETTINGS
-- =====================================================
CREATE TABLE IF NOT EXISTS paystack_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Paystack Credentials (should be encrypted)
    public_key TEXT NOT NULL,
    secret_key TEXT NOT NULL,
    
    -- Settings
    is_active BOOLEAN DEFAULT true,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    UNIQUE(organization_id)
);

CREATE INDEX idx_paystack_settings_organization_id ON paystack_settings(organization_id);
CREATE INDEX idx_paystack_settings_is_active ON paystack_settings(is_active);

-- =====================================================
-- TABLE 21: MEMBER_PINS
-- =====================================================
CREATE TABLE IF NOT EXISTS member_pins (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    
    -- PIN Security
    pin_hash TEXT NOT NULL,
    pin_attempts INTEGER DEFAULT 0,
    locked_until TIMESTAMPTZ,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    UNIQUE(member_id)
);

CREATE INDEX idx_member_pins_member_id ON member_pins(member_id);

-- =====================================================
-- TABLE 22: STAFF_ACTIVITY_LOGS
-- =====================================================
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
    action_category TEXT NOT NULL,
    
    -- Target Entity
    target_type TEXT,
    target_id UUID,
    target_name TEXT,
    
    -- Additional Information
    details JSONB,
    
    -- Request Information
    ip_address TEXT,
    user_agent TEXT,
    session_id TEXT,
    
    -- Platform Level Actions
    is_platform_level BOOLEAN DEFAULT false,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_staff_activity_logs_organization_id ON staff_activity_logs(organization_id);
CREATE INDEX idx_staff_activity_logs_staff_id ON staff_activity_logs(staff_id);
CREATE INDEX idx_staff_activity_logs_action_category ON staff_activity_logs(action_category);
CREATE INDEX idx_staff_activity_logs_target_type ON staff_activity_logs(target_type);
CREATE INDEX idx_staff_activity_logs_created_at ON staff_activity_logs(created_at);

-- =====================================================
-- TABLE 23: SYSTEM_LOGS
-- =====================================================
CREATE TABLE IF NOT EXISTS system_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Log Details
    action_type TEXT NOT NULL,
    actor_id UUID,
    actor_role TEXT,
    
    -- Resource Information
    resource_type TEXT,
    resource_id UUID,
    
    -- Changes
    changes JSONB,
    
    -- Request Information
    ip_address TEXT,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_system_logs_organization_id ON system_logs(organization_id);
CREATE INDEX idx_system_logs_action_type ON system_logs(action_type);
CREATE INDEX idx_system_logs_actor_id ON system_logs(actor_id);
CREATE INDEX idx_system_logs_created_at ON system_logs(created_at);

-- =====================================================
-- TABLE 24: SYSTEM_SETTINGS
-- =====================================================
CREATE TABLE IF NOT EXISTS system_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Setting Details
    key TEXT NOT NULL UNIQUE,
    value JSONB NOT NULL,
    
    -- Metadata
    updated_by UUID,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_system_settings_key ON system_settings(key);

-- =====================================================
-- TABLE 25: WITHDRAWAL_REQUESTS
-- =====================================================
CREATE TABLE IF NOT EXISTS withdrawal_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Withdrawal Details
    amount NUMERIC(15, 2) NOT NULL,
    
    -- Banking Information
    bank_account_number TEXT NOT NULL,
    bank_account_name TEXT NOT NULL,
    bank_code TEXT NOT NULL,
    
    -- Status
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'completed')),
    rejection_reason TEXT,
    
    -- Processing Information
    processed_by UUID,
    processed_at TIMESTAMPTZ,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_withdrawal_requests_member_id ON withdrawal_requests(member_id);
CREATE INDEX idx_withdrawal_requests_organization_id ON withdrawal_requests(organization_id);
CREATE INDEX idx_withdrawal_requests_status ON withdrawal_requests(status);
CREATE INDEX idx_withdrawal_requests_created_at ON withdrawal_requests(created_at);

-- =====================================================
-- TRIGGERS FOR UPDATED_AT
-- =====================================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply trigger to tables with updated_at column
CREATE TRIGGER update_organizations_updated_at BEFORE UPDATE ON organizations
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_members_updated_at BEFORE UPDATE ON members
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_member_wallets_updated_at BEFORE UPDATE ON member_wallets
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_cooperative_wallets_updated_at BEFORE UPDATE ON cooperative_wallets
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_loan_types_updated_at BEFORE UPDATE ON loan_types
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_loans_updated_at BEFORE UPDATE ON loans
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_transactions_updated_at BEFORE UPDATE ON transactions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_savings_plans_updated_at BEFORE UPDATE ON savings_plans
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_cooperative_services_updated_at BEFORE UPDATE ON cooperative_services
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_organization_admins_updated_at BEFORE UPDATE ON organization_admins
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_cooperative_users_updated_at BEFORE UPDATE ON cooperative_users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_coopeasy_admins_updated_at BEFORE UPDATE ON coopeasy_admins
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_paystack_settings_updated_at BEFORE UPDATE ON paystack_settings
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_member_pins_updated_at BEFORE UPDATE ON member_pins
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_withdrawal_requests_updated_at BEFORE UPDATE ON withdrawal_requests
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =====================================================
-- COMMENTS FOR DOCUMENTATION
-- =====================================================

COMMENT ON TABLE organizations IS 'Cooperative organizations with subscription management';
COMMENT ON TABLE members IS 'Individual members of cooperatives';
COMMENT ON TABLE member_wallets IS 'Financial wallets for member savings and deposits';
COMMENT ON TABLE cooperative_wallets IS 'Organizational wallets for cooperative funds';
COMMENT ON TABLE loan_types IS 'Configurable loan product templates';
COMMENT ON TABLE loans IS 'Loan applications and tracking';
COMMENT ON TABLE repayments IS 'Loan repayment transactions';
COMMENT ON TABLE transactions IS 'All financial transactions';
COMMENT ON TABLE contributions IS 'Member contributions and savings';
COMMENT ON TABLE savings_plans IS 'Member-created savings goals';
COMMENT ON TABLE cooperative_services IS 'Services offered by cooperatives';
COMMENT ON TABLE service_applications IS 'Member applications for services';
COMMENT ON TABLE organization_admins IS 'Administrative users for cooperatives';
COMMENT ON TABLE cooperative_users IS 'Staff members with various roles';
COMMENT ON TABLE super_admins IS 'Platform-level administrators';
COMMENT ON TABLE coopeasy_admins IS 'Platform staff members';
COMMENT ON TABLE custom_member_fields IS 'Organization-specific custom fields';
COMMENT ON TABLE notifications IS 'User notification system';
COMMENT ON TABLE broadcast_messages IS 'System-wide broadcast messages';
COMMENT ON TABLE paystack_settings IS 'Payment gateway configuration';
COMMENT ON TABLE member_pins IS 'PIN security for member accounts';
COMMENT ON TABLE staff_activity_logs IS 'Audit trail for staff actions';
COMMENT ON TABLE system_logs IS 'System-wide activity logs';
COMMENT ON TABLE system_settings IS 'Platform configuration settings';
COMMENT ON TABLE withdrawal_requests IS 'Member withdrawal requests';

-- =====================================================
-- INITIAL DATA (Optional - for testing)
-- =====================================================

-- Insert default system settings
INSERT INTO system_settings (key, value) VALUES
    ('app_name', '"TCSystem"'),
    ('app_version', '"1.0.0"'),
    ('maintenance_mode', 'false')
ON CONFLICT (key) DO NOTHING;

-- =====================================================
-- SCHEMA COMPLETE
-- =====================================================
