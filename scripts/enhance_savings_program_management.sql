-- Enhancement for Savings Program Management System
-- Adds comprehensive tracking and management features

-- Add additional management fields to savings_programs
ALTER TABLE savings_programs ADD COLUMN IF NOT EXISTS total_contributions_target DECIMAL(15,2);
ALTER TABLE savings_programs ADD COLUMN IF NOT EXISTS total_contributions_actual DECIMAL(15,2) DEFAULT 0;
ALTER TABLE savings_programs ADD COLUMN IF NOT EXISTS enrollment_start_date TIMESTAMP WITH TIME ZONE;
ALTER TABLE savings_programs ADD COLUMN IF NOT EXISTS enrollment_end_date TIMESTAMP WITH TIME ZONE;
ALTER TABLE savings_programs ADD COLUMN IF NOT EXISTS requires_approval BOOLEAN DEFAULT false;
ALTER TABLE savings_programs ADD COLUMN IF NOT EXISTS service_categories TEXT[];
ALTER TABLE savings_programs ADD COLUMN IF NOT EXISTS program_rules JSONB;
ALTER TABLE savings_programs ADD COLUMN IF NOT EXISTS metadata JSONB;

-- Add indexes for performance
CREATE INDEX IF NOT EXISTS idx_savings_programs_org_active 
  ON savings_programs(organization_id, is_active);

CREATE INDEX IF NOT EXISTS idx_savings_programs_enrollment_open 
  ON savings_programs(organization_id, enrollment_open);

-- Add computed columns tracking to member_program_enrollments
ALTER TABLE member_program_enrollments ADD COLUMN IF NOT EXISTS total_contributed DECIMAL(15,2) DEFAULT 0;
ALTER TABLE member_program_enrollments ADD COLUMN IF NOT EXISTS last_contribution_date TIMESTAMP WITH TIME ZONE;
ALTER TABLE member_program_enrollments ADD COLUMN IF NOT EXISTS contribution_count INTEGER DEFAULT 0;
ALTER TABLE member_program_enrollments ADD COLUMN IF NOT EXISTS enrollment_notes TEXT;

-- Create a view for program analytics
CREATE OR REPLACE VIEW savings_program_analytics AS
SELECT 
  sp.id AS program_id,
  sp.organization_id,
  sp.program_name,
  sp.program_type,
  sp.is_active,
  sp.enrollment_open,
  sp.max_participants,
  sp.current_participants,
  sp.total_contributions_target,
  sp.total_contributions_actual,
  sp.created_at,
  COUNT(DISTINCT mpe.id) AS total_enrollments,
  COUNT(DISTINCT CASE WHEN mpe.enrollment_status = 'active' THEN mpe.id END) AS active_enrollments,
  COALESCE(SUM(mpe.total_contributed), 0) AS total_amount_contributed,
  COALESCE(AVG(mpe.total_contributed), 0) AS avg_contribution_per_member,
  MAX(mpe.last_contribution_date) AS last_contribution_date,
  COALESCE(SUM(mpe.contribution_count), 0) AS total_contribution_transactions,
  CASE 
    WHEN sp.max_participants IS NOT NULL AND sp.max_participants > 0 
    THEN ROUND((sp.current_participants::DECIMAL / sp.max_participants::DECIMAL) * 100, 2)
    ELSE NULL 
  END AS capacity_percentage,
  CASE 
    WHEN sp.total_contributions_target IS NOT NULL AND sp.total_contributions_target > 0 
    THEN ROUND((sp.total_contributions_actual::DECIMAL / sp.total_contributions_target::DECIMAL) * 100, 2)
    ELSE NULL 
  END AS target_achievement_percentage
FROM savings_programs sp
LEFT JOIN member_program_enrollments mpe ON sp.id = mpe.program_id
GROUP BY sp.id;

-- Create function to update program contribution totals
CREATE OR REPLACE FUNCTION update_program_contribution_totals()
RETURNS TRIGGER AS $$
BEGIN
  -- Update the savings program's actual contributions
  UPDATE savings_programs
  SET total_contributions_actual = (
    SELECT COALESCE(SUM(sc.amount), 0)
    FROM savings_contributions sc
    WHERE sc.program_id = NEW.program_id
      AND sc.status = 'completed'
  )
  WHERE id = NEW.program_id;

  -- Update the member's enrollment totals
  UPDATE member_program_enrollments
  SET 
    total_contributed = (
      SELECT COALESCE(SUM(sc.amount), 0)
      FROM savings_contributions sc
      WHERE sc.enrollment_id = NEW.enrollment_id
        AND sc.status = 'completed'
    ),
    last_contribution_date = NEW.contribution_date,
    contribution_count = (
      SELECT COUNT(*)
      FROM savings_contributions sc
      WHERE sc.enrollment_id = NEW.enrollment_id
        AND sc.status = 'completed'
    )
  WHERE id = NEW.enrollment_id;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for automatic contribution tracking
DROP TRIGGER IF EXISTS trigger_update_contribution_totals ON savings_contributions;
CREATE TRIGGER trigger_update_contribution_totals
  AFTER INSERT OR UPDATE ON savings_contributions
  FOR EACH ROW
  WHEN (NEW.status = 'completed')
  EXECUTE FUNCTION update_program_contribution_totals();

-- Create function to check enrollment capacity
CREATE OR REPLACE FUNCTION check_enrollment_capacity()
RETURNS TRIGGER AS $$
DECLARE
  max_capacity INTEGER;
  current_count INTEGER;
BEGIN
  -- Get max participants for the program
  SELECT max_participants, current_participants
  INTO max_capacity, current_count
  FROM savings_programs
  WHERE id = NEW.program_id;

  -- Check if program has reached capacity
  IF max_capacity IS NOT NULL AND current_count >= max_capacity THEN
    RAISE EXCEPTION 'Program has reached maximum capacity of % participants', max_capacity;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for capacity checking
DROP TRIGGER IF EXISTS trigger_check_enrollment_capacity ON member_program_enrollments;
CREATE TRIGGER trigger_check_enrollment_capacity
  BEFORE INSERT ON member_program_enrollments
  FOR EACH ROW
  EXECUTE FUNCTION check_enrollment_capacity();

COMMENT ON COLUMN savings_programs.total_contributions_target IS 'Target total amount to be contributed by all members';
COMMENT ON COLUMN savings_programs.total_contributions_actual IS 'Actual total amount contributed by all members';
COMMENT ON COLUMN savings_programs.service_categories IS 'Array of service categories this program is associated with';
COMMENT ON COLUMN savings_programs.program_rules IS 'JSON object containing custom program rules and configurations';
COMMENT ON COLUMN savings_programs.requires_approval IS 'Whether enrollment requires admin approval';
COMMENT ON VIEW savings_program_analytics IS 'Comprehensive analytics view for savings program management';
