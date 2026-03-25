-- Migration 015: Auto-approve trial registrations at the database level
-- This acts as a safety net in case the application layer fails to set status="active"
-- for trial cooperatives at registration time.

-- Function: auto-approve organizations whose subscription_plan is 'trial'
CREATE OR REPLACE FUNCTION auto_approve_trial_organizations()
RETURNS TRIGGER AS $$
BEGIN
  -- When a new organization is inserted with subscription_plan = 'trial',
  -- immediately set status = 'active', subscription_status = 'trial'
  IF NEW.subscription_plan = 'trial' AND NEW.status = 'pending' THEN
    NEW.status := 'active';
    NEW.subscription_status := 'trial';
    NEW.approved_at := NOW();
    NEW.approved_by := 'system_auto_trial';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Drop existing trigger if any, then recreate
DROP TRIGGER IF EXISTS trg_auto_approve_trial ON organizations;

CREATE TRIGGER trg_auto_approve_trial
  BEFORE INSERT ON organizations
  FOR EACH ROW
  EXECUTE FUNCTION auto_approve_trial_organizations();

-- Also fix any existing 'pending' trial organizations that slipped through
UPDATE organizations
SET
  status = 'active',
  subscription_status = 'trial',
  approved_at = COALESCE(approved_at, created_at, NOW()),
  approved_by = COALESCE(approved_by, 'system_auto_trial'),
  updated_at = NOW()
WHERE
  subscription_plan = 'trial'
  AND status = 'pending';
