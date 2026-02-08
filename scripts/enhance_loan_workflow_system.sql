-- Enhanced Loan Workflow System Migration
-- This migration adds comprehensive loan management features including:
-- 1. Loan eligibility rules
-- 2. Guarantor approval tracking
-- 3. Loan repayment schedules
-- 4. Loan status history/timeline
-- 5. Eligibility checks logging

-- ===================================================================
-- 1. ADD MISSING COLUMNS TO LOANS TABLE
-- ===================================================================

-- Add guarantor approval tracking
ALTER TABLE loans
ADD COLUMN IF NOT EXISTS guarantor_approved BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS guarantor_approved_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS guarantor_approval_token TEXT,
ADD COLUMN IF NOT EXISTS guarantor_approval_expires_at TIMESTAMP WITH TIME ZONE;

-- Add second guarantor support
ALTER TABLE loans
ADD COLUMN IF NOT EXISTS guarantor2_name TEXT,
ADD COLUMN IF NOT EXISTS guarantor2_phone TEXT,
ADD COLUMN IF NOT EXISTS guarantor2_email TEXT,
ADD COLUMN IF NOT EXISTS guarantor2_address TEXT,
ADD COLUMN IF NOT EXISTS guarantor2_relationship TEXT,
ADD COLUMN IF NOT EXISTS guarantor2_occupation TEXT,
ADD COLUMN IF NOT EXISTS guarantor2_approved BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS guarantor2_approved_at TIMESTAMP WITH TIME ZONE;

-- Add approval workflow fields
ALTER TABLE loans
ADD COLUMN IF NOT EXISTS reviewed_by UUID REFERENCES cooperative_users(id),
ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS committee_reviewed BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS committee_reviewed_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS committee_reviewed_by UUID REFERENCES cooperative_users(id),
ADD COLUMN IF NOT EXISTS disbursement_authorized_by UUID REFERENCES cooperative_users(id),
ADD COLUMN IF NOT EXISTS disbursement_authorized_at TIMESTAMP WITH TIME ZONE;

-- Add loan tracking fields
ALTER TABLE loans
ADD COLUMN IF NOT EXISTS last_payment_date TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS next_payment_due_date TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS payments_made INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS payments_remaining INTEGER,
ADD COLUMN IF NOT EXISTS days_overdue INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS overdue_amount NUMERIC(15, 2) DEFAULT 0;

-- ===================================================================
-- 2. CREATE LOAN ELIGIBILITY RULES TABLE
-- ===================================================================

CREATE TABLE IF NOT EXISTS loan_eligibility_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  loan_type_id UUID REFERENCES loan_types(id) ON DELETE CASCADE,
  
  -- Membership requirements
  minimum_membership_months INTEGER DEFAULT 6,
  
  -- Savings requirements
  minimum_savings_balance NUMERIC(15, 2) DEFAULT 0,
  savings_to_loan_ratio NUMERIC(5, 2), -- e.g., 0.5 = can borrow 2x savings
  
  -- Contribution requirements
  require_contributions_up_to_date BOOLEAN DEFAULT true,
  maximum_outstanding_contributions NUMERIC(15, 2) DEFAULT 0,
  
  -- Existing loan requirements
  allow_multiple_loans BOOLEAN DEFAULT false,
  maximum_active_loans INTEGER DEFAULT 1,
  
  -- Credit history requirements
  check_previous_defaults BOOLEAN DEFAULT true,
  maximum_defaults_allowed INTEGER DEFAULT 0,
  require_clean_payment_history BOOLEAN DEFAULT false,
  
  -- Guarantor requirements
  guarantors_required INTEGER DEFAULT 1,
  guarantor_must_be_member BOOLEAN DEFAULT true,
  guarantor_minimum_savings NUMERIC(15, 2),
  
  -- Other requirements
  age_restriction_min INTEGER DEFAULT 18,
  age_restriction_max INTEGER,
  employment_required BOOLEAN DEFAULT false,
  
  -- Maximum loan calculation
  max_loan_multiplier NUMERIC(5, 2) DEFAULT 3.0, -- e.g., 3x monthly income
  max_loan_based_on TEXT DEFAULT 'savings', -- 'savings', 'income', 'shares', 'custom'
  
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Index for fast lookups
CREATE INDEX IF NOT EXISTS idx_loan_eligibility_rules_org 
ON loan_eligibility_rules(organization_id);

CREATE INDEX IF NOT EXISTS idx_loan_eligibility_rules_loan_type 
ON loan_eligibility_rules(loan_type_id);

-- ===================================================================
-- 3. CREATE LOAN REPAYMENT SCHEDULE TABLE
-- ===================================================================

CREATE TABLE IF NOT EXISTS loan_repayment_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_id UUID NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  
  installment_number INTEGER NOT NULL,
  due_date DATE NOT NULL,
  
  -- Payment breakdown
  principal_amount NUMERIC(15, 2) NOT NULL,
  interest_amount NUMERIC(15, 2) NOT NULL,
  total_amount NUMERIC(15, 2) NOT NULL,
  
  -- Payment tracking
  amount_paid NUMERIC(15, 2) DEFAULT 0,
  balance NUMERIC(15, 2),
  
  status TEXT DEFAULT 'pending', -- 'pending', 'paid', 'partial', 'overdue', 'waived'
  paid_date TIMESTAMP WITH TIME ZONE,
  payment_reference TEXT,
  
  -- Overdue tracking
  days_overdue INTEGER DEFAULT 0,
  late_fee NUMERIC(15, 2) DEFAULT 0,
  
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for schedule lookups
CREATE INDEX IF NOT EXISTS idx_loan_schedules_loan 
ON loan_repayment_schedules(loan_id);

CREATE INDEX IF NOT EXISTS idx_loan_schedules_member 
ON loan_repayment_schedules(member_id);

CREATE INDEX IF NOT EXISTS idx_loan_schedules_due_date 
ON loan_repayment_schedules(due_date);

CREATE INDEX IF NOT EXISTS idx_loan_schedules_status 
ON loan_repayment_schedules(status);

-- ===================================================================
-- 4. CREATE LOAN STATUS HISTORY TABLE
-- ===================================================================

CREATE TABLE IF NOT EXISTS loan_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_id UUID NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  
  old_status TEXT,
  new_status TEXT NOT NULL,
  
  changed_by UUID REFERENCES cooperative_users(id),
  changed_by_type TEXT, -- 'admin', 'system', 'member'
  changed_by_name TEXT,
  
  reason TEXT,
  notes TEXT,
  metadata JSONB,
  
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Index for tracking
CREATE INDEX IF NOT EXISTS idx_loan_status_history_loan 
ON loan_status_history(loan_id);

CREATE INDEX IF NOT EXISTS idx_loan_status_history_created 
ON loan_status_history(created_at);

-- ===================================================================
-- 5. CREATE GUARANTOR APPROVALS TABLE
-- ===================================================================

CREATE TABLE IF NOT EXISTS loan_guarantor_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_id UUID NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  
  guarantor_name TEXT NOT NULL,
  guarantor_phone TEXT NOT NULL,
  guarantor_email TEXT,
  guarantor_type TEXT DEFAULT 'primary', -- 'primary', 'secondary'
  guarantor_member_id UUID REFERENCES members(id),
  
  approval_status TEXT DEFAULT 'pending', -- 'pending', 'approved', 'declined'
  approval_token TEXT UNIQUE,
  token_expires_at TIMESTAMP WITH TIME ZONE,
  
  approved_at TIMESTAMP WITH TIME ZONE,
  declined_at TIMESTAMP WITH TIME ZONE,
  decline_reason TEXT,
  
  notification_sent BOOLEAN DEFAULT false,
  notification_sent_at TIMESTAMP WITH TIME ZONE,
  reminder_count INTEGER DEFAULT 0,
  last_reminder_at TIMESTAMP WITH TIME ZONE,
  
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_guarantor_approvals_loan 
ON loan_guarantor_approvals(loan_id);

CREATE INDEX IF NOT EXISTS idx_guarantor_approvals_token 
ON loan_guarantor_approvals(approval_token);

CREATE INDEX IF NOT EXISTS idx_guarantor_approvals_status 
ON loan_guarantor_approvals(approval_status);

-- ===================================================================
-- 6. CREATE LOAN ELIGIBILITY CHECKS TABLE (Audit Log)
-- ===================================================================

CREATE TABLE IF NOT EXISTS loan_eligibility_checks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  loan_type_id UUID REFERENCES loan_types(id),
  
  requested_amount NUMERIC(15, 2),
  requested_duration INTEGER,
  
  is_eligible BOOLEAN NOT NULL,
  eligibility_score NUMERIC(5, 2), -- 0-100 score
  
  -- Check results
  checks_passed JSONB, -- Array of passed checks
  checks_failed JSONB, -- Array of failed checks with reasons
  
  -- Member data at time of check
  membership_duration_months INTEGER,
  current_savings_balance NUMERIC(15, 2),
  active_loans_count INTEGER,
  total_outstanding_amount NUMERIC(15, 2),
  payment_history_status TEXT,
  
  max_eligible_amount NUMERIC(15, 2),
  recommended_amount NUMERIC(15, 2),
  
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_eligibility_checks_member 
ON loan_eligibility_checks(member_id);

CREATE INDEX IF NOT EXISTS idx_eligibility_checks_created 
ON loan_eligibility_checks(created_at);

-- ===================================================================
-- 7. CREATE TRIGGERS FOR AUTOMATIC UPDATES
-- ===================================================================

-- Function to update loan next_payment_due_date
CREATE OR REPLACE FUNCTION update_loan_next_payment_date()
RETURNS TRIGGER AS $$
BEGIN
  -- Update the next payment due date from the schedule
  UPDATE loans
  SET next_payment_due_date = (
    SELECT MIN(due_date)
    FROM loan_repayment_schedules
    WHERE loan_id = NEW.loan_id 
    AND status IN ('pending', 'partial', 'overdue')
  )
  WHERE id = NEW.loan_id;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger on schedule updates
CREATE TRIGGER trigger_update_loan_next_payment
AFTER INSERT OR UPDATE ON loan_repayment_schedules
FOR EACH ROW
EXECUTE FUNCTION update_loan_next_payment_date();

-- Function to log status changes
CREATE OR REPLACE FUNCTION log_loan_status_change()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO loan_status_history (
      loan_id,
      organization_id,
      old_status,
      new_status,
      changed_by_type,
      created_at
    ) VALUES (
      NEW.id,
      NEW.organization_id,
      OLD.status,
      NEW.status,
      'system',
      NOW()
    );
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger on loan status changes
CREATE TRIGGER trigger_log_loan_status_change
AFTER UPDATE ON loans
FOR EACH ROW
WHEN (OLD.status IS DISTINCT FROM NEW.status)
EXECUTE FUNCTION log_loan_status_change();

-- Function to calculate days overdue
CREATE OR REPLACE FUNCTION calculate_loan_overdue_days()
RETURNS TRIGGER AS $$
DECLARE
  overdue_days INTEGER;
  overdue_amt NUMERIC;
BEGIN
  -- Calculate days overdue for pending/partial schedules past due date
  SELECT 
    COALESCE(MAX(EXTRACT(DAY FROM (CURRENT_DATE - due_date))::INTEGER), 0),
    COALESCE(SUM(total_amount - amount_paid), 0)
  INTO overdue_days, overdue_amt
  FROM loan_repayment_schedules
  WHERE loan_id = NEW.loan_id
  AND status IN ('pending', 'partial', 'overdue')
  AND due_date < CURRENT_DATE;
  
  -- Update loan record
  UPDATE loans
  SET 
    days_overdue = GREATEST(overdue_days, 0),
    overdue_amount = GREATEST(overdue_amt, 0)
  WHERE id = NEW.loan_id;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to calculate overdue
CREATE TRIGGER trigger_calculate_overdue
AFTER INSERT OR UPDATE ON loan_repayment_schedules
FOR EACH ROW
EXECUTE FUNCTION calculate_loan_overdue_days();

-- ===================================================================
-- 8. CREATE VIEWS FOR EASY QUERYING
-- ===================================================================

-- Loan summary view with all relevant details
CREATE OR REPLACE VIEW loan_summary_view AS
SELECT 
  l.*,
  m.full_name AS member_name,
  m.member_id AS member_number,
  m.phone AS member_phone,
  m.email AS member_email,
  lt.name AS loan_type_name,
  lt.code AS loan_type_code,
  o.name AS organization_name,
  
  -- Payment statistics
  COALESCE(l.payments_made, 0) AS payments_completed,
  COALESCE(l.duration_months - l.payments_made, l.duration_months) AS payments_pending,
  ROUND((l.amount_paid / NULLIF(l.total_amount, 0)) * 100, 2) AS repayment_percentage,
  
  -- Schedule info
  (SELECT COUNT(*) FROM loan_repayment_schedules WHERE loan_id = l.id AND status = 'overdue') AS overdue_installments,
  (SELECT MIN(due_date) FROM loan_repayment_schedules WHERE loan_id = l.id AND status IN ('pending', 'overdue')) AS next_due_date,
  
  -- Guarantor approval status
  CASE 
    WHEN l.guarantor_approved AND (l.guarantor2_name IS NULL OR l.guarantor2_approved) THEN true
    ELSE false
  END AS all_guarantors_approved
  
FROM loans l
LEFT JOIN members m ON l.member_id = m.id
LEFT JOIN loan_types lt ON l.loan_type_id = lt.id
LEFT JOIN organizations o ON l.organization_id = o.id;

-- Comment on view
COMMENT ON VIEW loan_summary_view IS 'Comprehensive loan details with member and payment information';

-- ===================================================================
-- COMPLETION
-- ===================================================================

-- Add comments
COMMENT ON TABLE loan_eligibility_rules IS 'Defines eligibility criteria for loan applications';
COMMENT ON TABLE loan_repayment_schedules IS 'Tracks installment-based loan repayment schedules';
COMMENT ON TABLE loan_status_history IS 'Audit log of all loan status changes';
COMMENT ON TABLE loan_guarantor_approvals IS 'Tracks guarantor approval workflow';
COMMENT ON TABLE loan_eligibility_checks IS 'Logs all eligibility checks performed';

-- Migration completed
SELECT 'Enhanced Loan Workflow System Migration Completed Successfully' AS status;
