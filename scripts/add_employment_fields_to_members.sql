-- Migration: Add Employment Fields to Members Table
-- Purpose: Add occupation, employer, and monthly_income columns to support profile completion
-- Date: 2025-02-02

-- Add employment-related columns to members table
ALTER TABLE members
ADD COLUMN IF NOT EXISTS occupation TEXT,
ADD COLUMN IF NOT EXISTS employer TEXT,
ADD COLUMN IF NOT EXISTS monthly_income DECIMAL(15, 2);

-- Add comments for documentation
COMMENT ON COLUMN members.occupation IS 'Member job title or profession (e.g., Teacher, Engineer, Business Owner)';
COMMENT ON COLUMN members.employer IS 'Name of the company or organization where the member works';
COMMENT ON COLUMN members.monthly_income IS 'Monthly income in the local currency for loan eligibility assessment';

-- Create index on occupation for reporting/filtering
CREATE INDEX IF NOT EXISTS idx_members_occupation ON members(occupation);

-- Update RLS policies to allow members to update their own employment info
-- (This assumes existing RLS policies exist and need updating)

-- Display confirmation
DO $$
BEGIN
  RAISE NOTICE 'Employment fields migration completed successfully!';
  RAISE NOTICE '- Added occupation column (TEXT)';
  RAISE NOTICE '- Added employer column (TEXT)';
  RAISE NOTICE '- Added monthly_income column (DECIMAL)';
  RAISE NOTICE '- Created index on occupation field';
END $$;
