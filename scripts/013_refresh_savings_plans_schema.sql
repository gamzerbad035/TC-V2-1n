-- Force Supabase to reload its schema cache by touching the savings_plans table
-- This resolves stale schema cache errors like "Could not find the 'start_date' column"

-- Ensure start_date column exists with the correct type
ALTER TABLE savings_plans
  ADD COLUMN IF NOT EXISTS start_date date;

-- Backfill any rows missing start_date
UPDATE savings_plans
SET start_date = created_at::date
WHERE start_date IS NULL;

-- Set NOT NULL default going forward
ALTER TABLE savings_plans
  ALTER COLUMN start_date SET DEFAULT CURRENT_DATE;

-- Notify PostgREST to reload its schema cache
NOTIFY pgrst, 'reload schema';
