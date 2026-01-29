-- Migration: Safe fix for organizations_subscription_plan_check constraint
-- This script safely updates existing data before changing the constraint

-- Step 1: Drop the existing constraint FIRST
ALTER TABLE organizations DROP CONSTRAINT IF EXISTS organizations_subscription_plan_check;

-- Step 2: Update ALL existing organizations to valid plan values
-- Map old values to new values
UPDATE organizations SET subscription_plan = 'trial' WHERE subscription_plan IS NULL;
UPDATE organizations SET subscription_plan = 'basic_monthly' WHERE subscription_plan = 'monthly';
UPDATE organizations SET subscription_plan = 'standard_annual' WHERE subscription_plan = '3_months';
UPDATE organizations SET subscription_plan = 'standard_annual' WHERE subscription_plan = '6_months';
UPDATE organizations SET subscription_plan = 'standard_annual' WHERE subscription_plan = 'annual';
UPDATE organizations SET subscription_plan = 'standard_annual' WHERE subscription_plan = '1_year';

-- Update any remaining invalid values to standard_annual as default
UPDATE organizations 
SET subscription_plan = 'standard_annual' 
WHERE subscription_plan NOT IN ('trial', 'basic_monthly', 'basic_annual', 'standard_monthly', 'standard_annual', 'premium_monthly', 'premium_annual');

-- Step 3: NOW add the constraint after all data is valid
ALTER TABLE organizations ADD CONSTRAINT organizations_subscription_plan_check 
  CHECK (subscription_plan IN (
    'trial',
    'basic_monthly',
    'basic_annual',
    'standard_monthly',
    'standard_annual',
    'premium_monthly',
    'premium_annual'
  ));

-- Step 4: Add subscription_tier column if not exists
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS subscription_tier TEXT;

-- Step 5: Update subscription_tier based on subscription_plan
UPDATE organizations SET subscription_tier = 'trial' WHERE subscription_plan = 'trial';
UPDATE organizations SET subscription_tier = 'basic' WHERE subscription_plan LIKE 'basic_%';
UPDATE organizations SET subscription_tier = 'standard' WHERE subscription_plan LIKE 'standard_%';
UPDATE organizations SET subscription_tier = 'premium' WHERE subscription_plan LIKE 'premium_%';

-- Step 6: Add tier constraint if not exists
ALTER TABLE organizations DROP CONSTRAINT IF EXISTS organizations_subscription_tier_check;
ALTER TABLE organizations ADD CONSTRAINT organizations_subscription_tier_check 
  CHECK (subscription_tier IS NULL OR subscription_tier IN ('trial', 'basic', 'standard', 'premium'));
