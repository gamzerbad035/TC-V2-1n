-- Ensure start_date column exists in savings_plans table
-- This resolves the PostgREST schema cache error for this column

ALTER TABLE savings_plans
  ADD COLUMN IF NOT EXISTS start_date DATE DEFAULT CURRENT_DATE;

-- Set start_date for any rows that don't have one yet
UPDATE savings_plans
  SET start_date = COALESCE(start_date, created_at::date)
  WHERE start_date IS NULL;

-- Also ensure withdrawal_requests has savings_plan_id column
ALTER TABLE withdrawal_requests
  ADD COLUMN IF NOT EXISTS savings_plan_id UUID REFERENCES savings_plans(id) ON DELETE SET NULL;

-- Ensure contribution_frequency column exists
ALTER TABLE savings_plans
  ADD COLUMN IF NOT EXISTS contribution_frequency TEXT DEFAULT 'monthly';

-- Ensure lock_until_target column exists
ALTER TABLE savings_plans
  ADD COLUMN IF NOT EXISTS lock_until_target BOOLEAN DEFAULT FALSE;

-- Notify PostgREST to reload schema cache
NOTIFY pgrst, 'reload schema';
