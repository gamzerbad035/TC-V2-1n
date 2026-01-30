-- =====================================================
-- COOPERATIVE SAVINGS MANAGEMENT SYSTEM
-- Creates tables for admin-created savings programs
-- that members can join and contribute to
-- =====================================================

-- TABLE 1: COOPERATIVE_SAVINGS_PROGRAMS
-- Admin-created savings programs that members can join
CREATE TABLE IF NOT EXISTS cooperative_savings_programs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Program Details
    program_name TEXT NOT NULL,
    description TEXT,
    program_type TEXT DEFAULT 'voluntary' CHECK (program_type IN ('voluntary', 'mandatory', 'target_based')),
    
    -- Financial Settings
    min_contribution NUMERIC(15, 2) DEFAULT 0 CHECK (min_contribution >= 0),
    max_contribution NUMERIC(15, 2),
    target_amount NUMERIC(15, 2),
    interest_rate NUMERIC(5, 2) DEFAULT 0 CHECK (interest_rate >= 0 AND interest_rate <= 100),
    
    -- Duration & Frequency
    contribution_frequency TEXT CHECK (contribution_frequency IN ('daily', 'weekly', 'monthly', 'quarterly', 'yearly', 'flexible')),
    duration_months INTEGER,
    maturity_date DATE,
    
    -- Withdrawal Settings
    allow_early_withdrawal BOOLEAN DEFAULT false,
    withdrawal_penalty_percent NUMERIC(5, 2) DEFAULT 0,
    lock_until_maturity BOOLEAN DEFAULT false,
    
    -- Enrollment Settings
    requires_approval BOOLEAN DEFAULT false,
    max_participants INTEGER,
    enrollment_deadline DATE,
    
    -- Status
    status TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'closed', 'completed')),
    
    -- Metadata
    created_by UUID,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    CHECK (max_contribution IS NULL OR max_contribution >= min_contribution)
);

CREATE INDEX idx_coop_savings_programs_org ON cooperative_savings_programs(organization_id);
CREATE INDEX idx_coop_savings_programs_status ON cooperative_savings_programs(status) WHERE status = 'active';
CREATE INDEX idx_coop_savings_programs_enrollment ON cooperative_savings_programs(enrollment_deadline) WHERE status = 'active';

COMMENT ON TABLE cooperative_savings_programs IS 'Savings programs created by cooperative admins for members to join';


-- TABLE 2: MEMBER_SAVINGS_ENROLLMENTS
-- Tracks which members have joined which savings programs
CREATE TABLE IF NOT EXISTS member_savings_enrollments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    program_id UUID NOT NULL REFERENCES cooperative_savings_programs(id) ON DELETE CASCADE,
    member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Enrollment Details
    enrollment_date TIMESTAMPTZ DEFAULT NOW(),
    monthly_contribution_amount NUMERIC(15, 2) DEFAULT 0 CHECK (monthly_contribution_amount >= 0),
    
    -- Balance & Tracking
    current_balance NUMERIC(15, 2) DEFAULT 0 CHECK (current_balance >= 0),
    total_contributed NUMERIC(15, 2) DEFAULT 0 CHECK (total_contributed >= 0),
    interest_earned NUMERIC(15, 2) DEFAULT 0 CHECK (interest_earned >= 0),
    total_withdrawn NUMERIC(15, 2) DEFAULT 0 CHECK (total_withdrawn >= 0),
    
    -- Auto-debit Settings
    auto_debit_enabled BOOLEAN DEFAULT false,
    auto_debit_amount NUMERIC(15, 2),
    last_debit_date DATE,
    next_debit_date DATE,
    
    -- Status
    status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'paused', 'completed', 'cancelled')),
    approval_status TEXT DEFAULT 'pending' CHECK (approval_status IN ('pending', 'approved', 'rejected')),
    approved_by UUID,
    approved_at TIMESTAMPTZ,
    rejection_reason TEXT,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    -- Ensure unique enrollment per member per program
    UNIQUE(program_id, member_id)
);

CREATE INDEX idx_member_savings_enrollments_program ON member_savings_enrollments(program_id);
CREATE INDEX idx_member_savings_enrollments_member ON member_savings_enrollments(member_id);
CREATE INDEX idx_member_savings_enrollments_org ON member_savings_enrollments(organization_id);
CREATE INDEX idx_member_savings_enrollments_status ON member_savings_enrollments(status);
CREATE INDEX idx_member_savings_enrollments_approval ON member_savings_enrollments(approval_status) WHERE approval_status = 'pending';

COMMENT ON TABLE member_savings_enrollments IS 'Member enrollments in cooperative savings programs';


-- TABLE 3: SAVINGS_PROGRAM_TRANSACTIONS
-- All deposits and withdrawals for member savings programs
CREATE TABLE IF NOT EXISTS savings_program_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    enrollment_id UUID NOT NULL REFERENCES member_savings_enrollments(id) ON DELETE CASCADE,
    program_id UUID NOT NULL REFERENCES cooperative_savings_programs(id) ON DELETE CASCADE,
    member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Transaction Details
    transaction_type TEXT NOT NULL CHECK (transaction_type IN ('deposit', 'withdrawal', 'interest', 'penalty', 'refund')),
    amount NUMERIC(15, 2) NOT NULL CHECK (amount > 0),
    balance_before NUMERIC(15, 2) NOT NULL DEFAULT 0,
    balance_after NUMERIC(15, 2) NOT NULL DEFAULT 0,
    
    -- Source/Destination
    source TEXT CHECK (source IN ('wallet', 'bank', 'cash', 'transfer', 'auto_debit')),
    destination TEXT CHECK (destination IN ('wallet', 'bank', 'program')),
    
    -- Description & Notes
    description TEXT,
    reference_number TEXT UNIQUE,
    admin_notes TEXT,
    
    -- Status & Processing
    status TEXT DEFAULT 'completed' CHECK (status IN ('pending', 'processing', 'completed', 'failed', 'reversed')),
    processed_by UUID,
    processed_at TIMESTAMPTZ,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_savings_program_transactions_enrollment ON savings_program_transactions(enrollment_id);
CREATE INDEX idx_savings_program_transactions_program ON savings_program_transactions(program_id);
CREATE INDEX idx_savings_program_transactions_member ON savings_program_transactions(member_id);
CREATE INDEX idx_savings_program_transactions_type ON savings_program_transactions(transaction_type);
CREATE INDEX idx_savings_program_transactions_status ON savings_program_transactions(status);
CREATE INDEX idx_savings_program_transactions_created ON savings_program_transactions(created_at DESC);
CREATE INDEX idx_savings_program_transactions_reference ON savings_program_transactions(reference_number) WHERE reference_number IS NOT NULL;

COMMENT ON TABLE savings_program_transactions IS 'Transaction history for member savings program contributions and withdrawals';


-- TABLE 4: SAVINGS_WITHDRAWAL_REQUESTS
-- Handles withdrawal requests that need admin approval
CREATE TABLE IF NOT EXISTS savings_withdrawal_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    enrollment_id UUID NOT NULL REFERENCES member_savings_enrollments(id) ON DELETE CASCADE,
    program_id UUID NOT NULL REFERENCES cooperative_savings_programs(id) ON DELETE CASCADE,
    member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Request Details
    requested_amount NUMERIC(15, 2) NOT NULL CHECK (requested_amount > 0),
    available_balance NUMERIC(15, 2) NOT NULL,
    reason TEXT NOT NULL,
    
    -- Approval Workflow
    status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'processed')),
    reviewed_by UUID,
    reviewed_at TIMESTAMPTZ,
    admin_notes TEXT,
    
    -- Processing
    transaction_id UUID REFERENCES savings_program_transactions(id),
    penalty_amount NUMERIC(15, 2) DEFAULT 0,
    net_amount NUMERIC(15, 2),
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_savings_withdrawal_requests_enrollment ON savings_withdrawal_requests(enrollment_id);
CREATE INDEX idx_savings_withdrawal_requests_program ON savings_withdrawal_requests(program_id);
CREATE INDEX idx_savings_withdrawal_requests_member ON savings_withdrawal_requests(member_id);
CREATE INDEX idx_savings_withdrawal_requests_status ON savings_withdrawal_requests(status) WHERE status = 'pending';
CREATE INDEX idx_savings_withdrawal_requests_created ON savings_withdrawal_requests(created_at DESC);

COMMENT ON TABLE savings_withdrawal_requests IS 'Member withdrawal requests requiring cooperative admin approval';


-- TABLE 5: SAVINGS_FUNDING_REQUESTS
-- Handles member requests to add additional funds from wallet to savings (requires approval)
CREATE TABLE IF NOT EXISTS savings_funding_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    enrollment_id UUID NOT NULL REFERENCES member_savings_enrollments(id) ON DELETE CASCADE,
    program_id UUID NOT NULL REFERENCES cooperative_savings_programs(id) ON DELETE CASCADE,
    member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    
    -- Request Details
    requested_amount NUMERIC(15, 2) NOT NULL CHECK (requested_amount > 0),
    wallet_balance NUMERIC(15, 2) NOT NULL,
    reason TEXT,
    
    -- Approval Workflow
    status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'processed')),
    reviewed_by UUID,
    reviewed_at TIMESTAMPTZ,
    admin_notes TEXT,
    
    -- Processing
    transaction_id UUID REFERENCES savings_program_transactions(id),
    processed_at TIMESTAMPTZ,
    
    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_savings_funding_requests_enrollment ON savings_funding_requests(enrollment_id);
CREATE INDEX idx_savings_funding_requests_program ON savings_funding_requests(program_id);
CREATE INDEX idx_savings_funding_requests_member ON savings_funding_requests(member_id);
CREATE INDEX idx_savings_funding_requests_status ON savings_funding_requests(status) WHERE status = 'pending';
CREATE INDEX idx_savings_funding_requests_created ON savings_funding_requests(created_at DESC);

COMMENT ON TABLE savings_funding_requests IS 'Member requests to fund savings from wallet requiring cooperative approval';


-- Create function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_savings_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Add triggers for updated_at
CREATE TRIGGER update_cooperative_savings_programs_updated_at
    BEFORE UPDATE ON cooperative_savings_programs
    FOR EACH ROW EXECUTE FUNCTION update_savings_updated_at();

CREATE TRIGGER update_member_savings_enrollments_updated_at
    BEFORE UPDATE ON member_savings_enrollments
    FOR EACH ROW EXECUTE FUNCTION update_savings_updated_at();

CREATE TRIGGER update_savings_program_transactions_updated_at
    BEFORE UPDATE ON savings_program_transactions
    FOR EACH ROW EXECUTE FUNCTION update_savings_updated_at();

CREATE TRIGGER update_savings_withdrawal_requests_updated_at
    BEFORE UPDATE ON savings_withdrawal_requests
    FOR EACH ROW EXECUTE FUNCTION update_savings_updated_at();

CREATE TRIGGER update_savings_funding_requests_updated_at
    BEFORE UPDATE ON savings_funding_requests
    FOR EACH ROW EXECUTE FUNCTION update_savings_updated_at();

-- Success message
SELECT 'Cooperative Savings Programs schema created successfully!' as status;
