-- =====================================================
-- COMPREHENSIVE SAVINGS MANAGEMENT SYSTEM - SIMPLIFIED
-- =====================================================

BEGIN;

-- =====================================================
-- TABLE: SAVINGS_PROGRAMS (Cooperative-Created Programs)
-- =====================================================
CREATE TABLE IF NOT EXISTS savings_programs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  
  -- Program Details
  program_name TEXT NOT NULL,
  description TEXT,
  program_type TEXT NOT NULL DEFAULT 'voluntary' CHECK (program_type IN ('voluntary', 'mandatory', 'targeted')),
  
  -- Financial Terms
  minimum_amount NUMERIC(15, 2) DEFAULT 0 CHECK (minimum_amount >= 0),
  maximum_amount NUMERIC(15, 2) CHECK (maximum_amount IS NULL OR maximum_amount >= minimum_amount),
  interest_rate NUMERIC(5, 2) DEFAULT 0 CHECK (interest_rate >= 0),
  interest_calculation TEXT DEFAULT 'none' CHECK (interest_calculation IN ('none', 'simple', 'compound')),
  interest_frequency TEXT DEFAULT 'annual' CHECK (interest_frequency IN ('monthly', 'quarterly', 'semi-annual', 'annual')),
  
  -- Duration and Withdrawal Rules
  lock_period_months INTEGER DEFAULT 0,
  allow_early_withdrawal BOOLEAN DEFAULT true,
  early_withdrawal_penalty_rate NUMERIC(5, 2) DEFAULT 0,
  maturity_period_months INTEGER,
  
  -- Contribution Settings
  contribution_frequency TEXT[] DEFAULT ARRAY['one-time', 'daily', 'weekly', 'monthly'],
  auto_renewal BOOLEAN DEFAULT false,
  
  -- Eligibility and Limits
  eligibility_criteria JSONB,
  max_participants INTEGER,
  current_participants INTEGER DEFAULT 0,
  
  -- Display and Status
  image_url TEXT,
  is_featured BOOLEAN DEFAULT false,
  display_order INTEGER DEFAULT 0,
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'closed', 'archived')),
  
  -- Metadata
  created_by UUID REFERENCES cooperative_users(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- =====================================================
-- TABLE: MEMBER_PROGRAM_ENROLLMENTS
-- =====================================================
CREATE TABLE IF NOT EXISTS member_program_enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  savings_program_id UUID NOT NULL REFERENCES savings_programs(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  
  -- Enrollment Details
  enrollment_date DATE DEFAULT CURRENT_DATE,
  target_amount NUMERIC(15, 2),
  current_balance NUMERIC(15, 2) DEFAULT 0 CHECK (current_balance >= 0),
  total_contributions NUMERIC(15, 2) DEFAULT 0,
  total_interest_earned NUMERIC(15, 2) DEFAULT 0,
  total_withdrawals NUMERIC(15, 2) DEFAULT 0,
  
  -- Contribution Settings
  contribution_frequency TEXT CHECK (contribution_frequency IN ('one-time', 'daily', 'weekly', 'monthly', 'quarterly')),
  contribution_amount NUMERIC(15, 2),
  auto_debit_enabled BOOLEAN DEFAULT false,
  next_contribution_date DATE,
  
  -- Lock and Maturity
  lock_until_date DATE,
  maturity_date DATE,
  
  -- Status
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'paused', 'completed', 'cancelled')),
  completion_date DATE,
  
  -- Metadata
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  
  UNIQUE(savings_program_id, member_id)
);

-- =====================================================
-- TABLE: SAVINGS_CONTRIBUTIONS
-- =====================================================
CREATE TABLE IF NOT EXISTS savings_contributions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  enrollment_id UUID NOT NULL REFERENCES member_program_enrollments(id) ON DELETE CASCADE,
  savings_program_id UUID NOT NULL REFERENCES savings_programs(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  
  -- Transaction Details
  amount NUMERIC(15, 2) NOT NULL CHECK (amount > 0),
  transaction_type TEXT DEFAULT 'contribution' CHECK (transaction_type IN ('contribution', 'interest', 'bonus', 'penalty_reversal')),
  source TEXT DEFAULT 'wallet' CHECK (source IN ('wallet', 'bank_transfer', 'cash', 'payroll_deduction')),
  
  -- Balance Tracking
  balance_before NUMERIC(15, 2) NOT NULL,
  balance_after NUMERIC(15, 2) NOT NULL,
  
  -- Reference
  description TEXT,
  reference_number TEXT UNIQUE,
  
  -- Status
  status TEXT DEFAULT 'completed' CHECK (status IN ('pending', 'completed', 'failed', 'reversed')),
  
  -- Metadata
  created_at TIMESTAMPTZ DEFAULT NOW(),
  processed_at TIMESTAMPTZ,
  processed_by UUID REFERENCES cooperative_users(id)
);

-- =====================================================
-- TABLE: SAVINGS_WITHDRAWAL_REQUESTS
-- =====================================================
CREATE TABLE IF NOT EXISTS savings_withdrawal_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  enrollment_id UUID NOT NULL REFERENCES member_program_enrollments(id) ON DELETE CASCADE,
  savings_program_id UUID NOT NULL REFERENCES savings_programs(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  
  -- Request Details
  amount NUMERIC(15, 2) NOT NULL CHECK (amount > 0),
  current_balance NUMERIC(15, 2) NOT NULL,
  is_early_withdrawal BOOLEAN DEFAULT false,
  withdrawal_reason TEXT,
  
  -- Approval Workflow
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled', 'processed')),
  requested_date DATE DEFAULT CURRENT_DATE,
  reviewed_by UUID REFERENCES cooperative_users(id),
  reviewed_at TIMESTAMPTZ,
  admin_notes TEXT,
  rejection_reason TEXT,
  
  -- Penalty Calculation
  penalty_amount NUMERIC(15, 2) DEFAULT 0,
  net_withdrawal_amount NUMERIC(15, 2),
  
  -- Processing
  processed_at TIMESTAMPTZ,
  wallet_transaction_id UUID,
  
  -- Metadata
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- =====================================================
-- TABLE: SAVINGS_INTEREST_CALCULATIONS
-- =====================================================
CREATE TABLE IF NOT EXISTS savings_interest_calculations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  enrollment_id UUID NOT NULL REFERENCES member_program_enrollments(id) ON DELETE CASCADE,
  savings_program_id UUID NOT NULL REFERENCES savings_programs(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  
  -- Calculation Details
  calculation_period_start DATE NOT NULL,
  calculation_period_end DATE NOT NULL,
  average_balance NUMERIC(15, 2) NOT NULL,
  interest_rate NUMERIC(5, 2) NOT NULL,
  interest_amount NUMERIC(15, 2) NOT NULL CHECK (interest_amount >= 0),
  
  -- Status
  status TEXT DEFAULT 'calculated' CHECK (status IN ('calculated', 'posted', 'reversed')),
  posted_at TIMESTAMPTZ,
  
  -- Metadata
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- =====================================================
-- INDEXES
-- =====================================================
CREATE INDEX IF NOT EXISTS idx_savings_programs_organization ON savings_programs(organization_id);
CREATE INDEX IF NOT EXISTS idx_savings_programs_status ON savings_programs(status);

CREATE INDEX IF NOT EXISTS idx_member_enrollments_program ON member_program_enrollments(savings_program_id);
CREATE INDEX IF NOT EXISTS idx_member_enrollments_member ON member_program_enrollments(member_id);
CREATE INDEX IF NOT EXISTS idx_member_enrollments_status ON member_program_enrollments(status);
CREATE INDEX IF NOT EXISTS idx_member_enrollments_org ON member_program_enrollments(organization_id);

CREATE INDEX IF NOT EXISTS idx_savings_contributions_enrollment ON savings_contributions(enrollment_id);
CREATE INDEX IF NOT EXISTS idx_savings_contributions_member ON savings_contributions(member_id);
CREATE INDEX IF NOT EXISTS idx_savings_contributions_date ON savings_contributions(created_at);

CREATE INDEX IF NOT EXISTS idx_withdrawal_requests_status ON savings_withdrawal_requests(status);
CREATE INDEX IF NOT EXISTS idx_withdrawal_requests_member ON savings_withdrawal_requests(member_id);
CREATE INDEX IF NOT EXISTS idx_withdrawal_requests_program ON savings_withdrawal_requests(savings_program_id);

CREATE INDEX IF NOT EXISTS idx_interest_calculations_enrollment ON savings_interest_calculations(enrollment_id);
CREATE INDEX IF NOT EXISTS idx_interest_calculations_period ON savings_interest_calculations(calculation_period_start, calculation_period_end);

COMMIT;
