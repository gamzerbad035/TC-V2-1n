-- =====================================================
-- COMPREHENSIVE SAVINGS PROGRAMS SYSTEM
-- For cooperative-managed savings programs that members can join
-- =====================================================

-- =====================================================
-- DROP EXISTING OBJECTS (if any)
-- =====================================================
DROP TABLE IF EXISTS savings_interest_calculations CASCADE;
DROP TABLE IF EXISTS savings_withdrawal_requests CASCADE;
DROP TABLE IF EXISTS savings_contributions CASCADE;
DROP TABLE IF EXISTS member_program_enrollments CASCADE;
DROP TABLE IF EXISTS savings_programs CASCADE;

-- =====================================================
-- TABLE: savings_programs
-- Cooperative-created savings programs that members can join
-- =====================================================
CREATE TABLE savings_programs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  program_name TEXT NOT NULL,
  description TEXT,
  
  -- Program Configuration
  program_type TEXT NOT NULL CHECK (program_type IN ('fixed', 'flexible', 'target', 'thrift', 'investment')),
  minimum_contribution DECIMAL(15, 2) NOT NULL DEFAULT 0,
  maximum_contribution DECIMAL(15, 2),
  
  -- Interest Configuration
  interest_rate DECIMAL(5, 2) DEFAULT 0, -- Annual interest rate percentage
  interest_calculation_method TEXT CHECK (interest_calculation_method IN ('simple', 'compound', 'none')) DEFAULT 'none',
  interest_period TEXT CHECK (interest_period IN ('daily', 'monthly', 'quarterly', 'annually')) DEFAULT 'monthly',
  
  -- Duration Settings
  lock_in_period_days INTEGER DEFAULT 0, -- Minimum days before withdrawal
  program_duration_months INTEGER, -- NULL for indefinite programs
  maturity_date DATE,
  
  -- Contribution Settings
  contribution_frequency TEXT CHECK (contribution_frequency IN ('daily', 'weekly', 'monthly', 'quarterly', 'one-time', 'flexible')) DEFAULT 'flexible',
  auto_deduct_enabled BOOLEAN DEFAULT false,
  
  -- Limits
  max_participants INTEGER, -- NULL for unlimited
  current_participants INTEGER DEFAULT 0,
  
  -- Status
  is_active BOOLEAN DEFAULT true,
  enrollment_open BOOLEAN DEFAULT true,
  
  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_by UUID REFERENCES auth.users(id),
  
  -- Constraints
  CONSTRAINT positive_min_contribution CHECK (minimum_contribution >= 0),
  CONSTRAINT valid_max_contribution CHECK (maximum_contribution IS NULL OR maximum_contribution >= minimum_contribution),
  CONSTRAINT valid_interest_rate CHECK (interest_rate >= 0 AND interest_rate <= 100)
);

-- =====================================================
-- TABLE: member_program_enrollments
-- Tracks which members joined which savings programs
-- =====================================================
CREATE TABLE member_program_enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id UUID NOT NULL REFERENCES savings_programs(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  
  -- Enrollment Details
  enrolled_amount DECIMAL(15, 2) NOT NULL DEFAULT 0, -- Total amount saved in this program
  target_amount DECIMAL(15, 2), -- Optional personal target
  
  -- Auto-deduction Settings
  auto_deduct_enabled BOOLEAN DEFAULT false,
  auto_deduct_amount DECIMAL(15, 2),
  auto_deduct_frequency TEXT CHECK (auto_deduct_frequency IN ('daily', 'weekly', 'monthly', 'quarterly')),
  last_auto_deduct_date DATE,
  next_auto_deduct_date DATE,
  
  -- Status
  enrollment_status TEXT NOT NULL DEFAULT 'active' CHECK (enrollment_status IN ('active', 'paused', 'completed', 'withdrawn')),
  enrollment_date TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  maturity_date DATE,
  
  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Constraints
  CONSTRAINT unique_member_program UNIQUE (program_id, member_id),
  CONSTRAINT positive_enrolled_amount CHECK (enrolled_amount >= 0)
);

-- =====================================================
-- TABLE: savings_contributions
-- Tracks all contributions to savings programs
-- =====================================================
CREATE TABLE savings_contributions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  enrollment_id UUID NOT NULL REFERENCES member_program_enrollments(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  program_id UUID NOT NULL REFERENCES savings_programs(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  
  -- Contribution Details
  amount DECIMAL(15, 2) NOT NULL,
  contribution_type TEXT NOT NULL CHECK (contribution_type IN ('manual', 'auto-deduct', 'interest', 'bonus', 'transfer')),
  
  -- Payment Information
  payment_method TEXT CHECK (payment_method IN ('wallet', 'bank_transfer', 'cash', 'card', 'system')),
  transaction_reference TEXT,
  
  -- Status
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('pending', 'completed', 'failed', 'reversed')),
  
  -- Metadata
  contribution_date TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  processed_by UUID REFERENCES auth.users(id),
  notes TEXT,
  
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Constraints
  CONSTRAINT positive_contribution CHECK (amount > 0)
);

-- =====================================================
-- TABLE: savings_withdrawal_requests
-- Members request withdrawals which need cooperative approval
-- =====================================================
CREATE TABLE savings_withdrawal_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  enrollment_id UUID NOT NULL REFERENCES member_program_enrollments(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  program_id UUID NOT NULL REFERENCES savings_programs(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  
  -- Withdrawal Details
  requested_amount DECIMAL(15, 2) NOT NULL,
  available_balance DECIMAL(15, 2) NOT NULL,
  withdrawal_reason TEXT,
  
  -- Approval Workflow
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'completed')),
  reviewed_by UUID REFERENCES auth.users(id),
  reviewed_at TIMESTAMP WITH TIME ZONE,
  review_notes TEXT,
  
  -- Penalty (if early withdrawal)
  penalty_amount DECIMAL(15, 2) DEFAULT 0,
  penalty_reason TEXT,
  
  -- Payment
  payment_method TEXT CHECK (payment_method IN ('wallet', 'bank_transfer', 'cash', 'card')),
  transaction_reference TEXT,
  disbursed_at TIMESTAMP WITH TIME ZONE,
  
  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Constraints
  CONSTRAINT positive_requested_amount CHECK (requested_amount > 0),
  CONSTRAINT positive_penalty CHECK (penalty_amount >= 0)
);

-- =====================================================
-- TABLE: savings_interest_calculations
-- Tracks interest calculations for savings programs
-- =====================================================
CREATE TABLE savings_interest_calculations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  enrollment_id UUID NOT NULL REFERENCES member_program_enrollments(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  program_id UUID NOT NULL REFERENCES savings_programs(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  
  -- Calculation Details
  calculation_period_start DATE NOT NULL,
  calculation_period_end DATE NOT NULL,
  principal_amount DECIMAL(15, 2) NOT NULL,
  interest_rate DECIMAL(5, 2) NOT NULL,
  interest_earned DECIMAL(15, 2) NOT NULL,
  
  -- Status
  status TEXT NOT NULL DEFAULT 'calculated' CHECK (status IN ('calculated', 'approved', 'paid')),
  paid_at TIMESTAMP WITH TIME ZONE,
  
  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Constraints
  CONSTRAINT positive_principal CHECK (principal_amount >= 0),
  CONSTRAINT positive_interest CHECK (interest_earned >= 0)
);

-- =====================================================
-- INDEXES
-- =====================================================
CREATE INDEX idx_savings_programs_org ON savings_programs(organization_id);
CREATE INDEX idx_savings_programs_active ON savings_programs(is_active, enrollment_open);

CREATE INDEX idx_enrollments_program ON member_program_enrollments(program_id);
CREATE INDEX idx_enrollments_member ON member_program_enrollments(member_id);
CREATE INDEX idx_enrollments_org ON member_program_enrollments(organization_id);
CREATE INDEX idx_enrollments_status ON member_program_enrollments(enrollment_status);

CREATE INDEX idx_contributions_enrollment ON savings_contributions(enrollment_id);
CREATE INDEX idx_contributions_member ON savings_contributions(member_id);
CREATE INDEX idx_contributions_program ON savings_contributions(program_id);
CREATE INDEX idx_contributions_date ON savings_contributions(contribution_date);

CREATE INDEX idx_withdrawals_status ON savings_withdrawal_requests(status);
CREATE INDEX idx_withdrawals_member ON savings_withdrawal_requests(member_id);
CREATE INDEX idx_withdrawals_program ON savings_withdrawal_requests(program_id);

CREATE INDEX idx_interest_enrollment ON savings_interest_calculations(enrollment_id);

-- =====================================================
-- ROW LEVEL SECURITY (RLS)
-- =====================================================
ALTER TABLE savings_programs ENABLE ROW LEVEL SECURITY;
ALTER TABLE member_program_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE savings_contributions ENABLE ROW LEVEL SECURITY;
ALTER TABLE savings_withdrawal_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE savings_interest_calculations ENABLE ROW LEVEL SECURITY;

-- Policies for savings_programs
CREATE POLICY "Organizations can manage their programs"
  ON savings_programs FOR ALL
  USING (organization_id IN (
    SELECT organization_id FROM organization_admins WHERE user_id = auth.uid()
  ));

CREATE POLICY "Members can view active programs in their organization"
  ON savings_programs FOR SELECT
  USING (
    is_active = true AND
    organization_id IN (
      SELECT organization_id FROM members WHERE user_id = auth.uid()
    )
  );

-- Policies for member_program_enrollments
CREATE POLICY "Organizations can manage enrollments"
  ON member_program_enrollments FOR ALL
  USING (organization_id IN (
    SELECT organization_id FROM organization_admins WHERE user_id = auth.uid()
  ));

CREATE POLICY "Members can view their enrollments"
  ON member_program_enrollments FOR SELECT
  USING (member_id IN (
    SELECT id FROM members WHERE user_id = auth.uid()
  ));

CREATE POLICY "Members can create their enrollments"
  ON member_program_enrollments FOR INSERT
  WITH CHECK (member_id IN (
    SELECT id FROM members WHERE user_id = auth.uid()
  ));

-- Policies for savings_contributions
CREATE POLICY "Organizations can manage contributions"
  ON savings_contributions FOR ALL
  USING (organization_id IN (
    SELECT organization_id FROM organization_admins WHERE user_id = auth.uid()
  ));

CREATE POLICY "Members can view their contributions"
  ON savings_contributions FOR SELECT
  USING (member_id IN (
    SELECT id FROM members WHERE user_id = auth.uid()
  ));

CREATE POLICY "Members can create their contributions"
  ON savings_contributions FOR INSERT
  WITH CHECK (member_id IN (
    SELECT id FROM members WHERE user_id = auth.uid()
  ));

-- Policies for savings_withdrawal_requests
CREATE POLICY "Organizations can manage withdrawal requests"
  ON savings_withdrawal_requests FOR ALL
  USING (organization_id IN (
    SELECT organization_id FROM organization_admins WHERE user_id = auth.uid()
  ));

CREATE POLICY "Members can view their withdrawal requests"
  ON savings_withdrawal_requests FOR SELECT
  USING (member_id IN (
    SELECT id FROM members WHERE user_id = auth.uid()
  ));

CREATE POLICY "Members can create withdrawal requests"
  ON savings_withdrawal_requests FOR INSERT
  WITH CHECK (member_id IN (
    SELECT id FROM members WHERE user_id = auth.uid()
  ));

-- Policies for savings_interest_calculations
CREATE POLICY "Organizations can manage interest calculations"
  ON savings_interest_calculations FOR ALL
  USING (organization_id IN (
    SELECT organization_id FROM organization_admins WHERE user_id = auth.uid()
  ));

CREATE POLICY "Members can view their interest calculations"
  ON savings_interest_calculations FOR SELECT
  USING (member_id IN (
    SELECT id FROM members WHERE user_id = auth.uid()
  ));

-- =====================================================
-- COMPLETION MESSAGE
-- =====================================================
SELECT 'Savings programs system created successfully!' as message;
