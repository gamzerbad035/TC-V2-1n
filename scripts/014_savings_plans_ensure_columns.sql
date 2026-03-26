-- Migration: Ensure savings_plans.start_date exists and force PostgREST schema cache reload
-- This addresses the "Could not find the 'start_date' column" schema cache error

-- Step 1: Add start_date if it doesn't already exist (idempotent)
ALTER TABLE savings_plans
  ADD COLUMN IF NOT EXISTS start_date DATE NOT NULL DEFAULT CURRENT_DATE;

-- Step 2: Backfill any NULL rows that may exist
UPDATE savings_plans
  SET start_date = COALESCE(created_at::DATE, CURRENT_DATE)
  WHERE start_date IS NULL;

-- Step 3: Also ensure contribution_frequency exists (used in the insert)
ALTER TABLE savings_plans
  ADD COLUMN IF NOT EXISTS contribution_frequency TEXT DEFAULT 'monthly';

-- Step 4: Ensure lock_until_target exists
ALTER TABLE savings_plans
  ADD COLUMN IF NOT EXISTS lock_until_target BOOLEAN DEFAULT FALSE;

-- Step 5: Force PostgREST to reload its schema cache
-- This is the correct channel name for Supabase's PostgREST instance
NOTIFY pgrst, 'reload schema';
