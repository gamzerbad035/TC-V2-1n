-- Migration: Fix organizations_subscription_plan_check constraint
-- This script updates the constraint to accept the new tier-based subscription plans
-- Run this script to fix the "violates check constraint" error

-- Step 1: Drop the existing constraint
ALTER TABLE organizations DROP CONSTRAINT IF EXISTS organizations_subscription_plan_check;

-- Step 2: Add the updated constraint with all valid plan values
ALTER TABLE organizations ADD CONSTRAINT organizations_subscription_plan_check 
  CHECK (subscription_plan IS NULL OR subscription_plan IN (
    'trial',
    'basic_monthly',
    'basic_annual',
    'standard_monthly',
    'standard_annual',
    'premium_monthly',
    'premium_annual'
  ));

-- Step 3: Migrate any existing organizations with old plan values
UPDATE organizations SET subscription_plan = 'basic_monthly' WHERE subscription_plan = 'monthly';
UPDATE organizations SET subscription_plan = 'standard_annual' WHERE subscription_plan IN ('3_months', '6_months', 'annual', '1_year');

-- Step 4: Add subscription_tier column if not exists
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS subscription_tier TEXT;

-- Step 5: Drop and recreate the tier constraint
ALTER TABLE organizations DROP CONSTRAINT IF EXISTS organizations_subscription_tier_check;
ALTER TABLE organizations ADD CONSTRAINT organizations_subscription_tier_check 
  CHECK (subscription_tier IS NULL OR subscription_tier IN ('trial', 'basic', 'standard', 'premium'));

-- Step 6: Update subscription_tier based on subscription_plan
UPDATE organizations SET subscription_tier = 'trial' WHERE subscription_plan = 'trial';
UPDATE organizations SET subscription_tier = 'basic' WHERE subscription_plan LIKE 'basic_%';
UPDATE organizations SET subscription_tier = 'standard' WHERE subscription_plan LIKE 'standard_%';
UPDATE organizations SET subscription_tier = 'premium' WHERE subscription_plan LIKE 'premium_%';

-- Step 7: Create or replace the trigger function
CREATE OR REPLACE FUNCTION update_subscription_tier()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.subscription_plan IS NULL THEN
    NEW.subscription_tier := NULL;
  ELSIF NEW.subscription_plan = 'trial' THEN
    NEW.subscription_tier := 'trial';
  ELSIF NEW.subscription_plan LIKE 'basic_%' THEN
    NEW.subscription_tier := 'basic';
  ELSIF NEW.subscription_plan LIKE 'standard_%' THEN
    NEW.subscription_tier := 'standard';
  ELSIF NEW.subscription_plan LIKE 'premium_%' THEN
    NEW.subscription_tier := 'premium';
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Step 8: Create the trigger
DROP TRIGGER IF EXISTS set_subscription_tier ON organizations;
CREATE TRIGGER set_subscription_tier
  BEFORE INSERT OR UPDATE OF subscription_plan ON organizations
  FOR EACH ROW
  EXECUTE FUNCTION update_subscription_tier();

-- Verify the constraint was updated
SELECT conname, pg_get_constraintdef(oid) 
FROM pg_constraint 
WHERE conname = 'organizations_subscription_plan_check';
