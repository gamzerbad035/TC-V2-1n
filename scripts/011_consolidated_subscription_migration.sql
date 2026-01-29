-- ============================================================================
-- CONSOLIDATED SUBSCRIPTION PLAN MIGRATION
-- ============================================================================
-- Purpose: Safely migrate subscription plans from old format to new tier-based format
-- Target: Fix organizations_subscription_plan_check constraint violation
-- 
-- STRATEGY:
-- 1. Use transactions for atomicity
-- 2. Drop constraint first (no data validation)
-- 3. Migrate all data to valid values
-- 4. Add new constraint after data is clean
-- 5. Add helper columns and triggers
-- ============================================================================

BEGIN;

-- ============================================================================
-- STEP 1: SAFELY DROP ALL RELATED CONSTRAINTS
-- ============================================================================
ALTER TABLE organizations DROP CONSTRAINT IF EXISTS organizations_subscription_plan_check;
ALTER TABLE organizations DROP CONSTRAINT IF EXISTS organizations_subscription_tier_check;

-- ============================================================================
-- STEP 2: ADD subscription_tier COLUMN IF NOT EXISTS
-- ============================================================================
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'organizations' AND column_name = 'subscription_tier'
    ) THEN
        ALTER TABLE organizations ADD COLUMN subscription_tier TEXT;
    END IF;
END
$$;

-- ============================================================================
-- STEP 3: MIGRATE ALL EXISTING DATA TO VALID PLAN VALUES
-- ============================================================================

-- Handle NULL values first
UPDATE organizations 
SET subscription_plan = 'trial' 
WHERE subscription_plan IS NULL;

-- Map old plan values to new tier-based values
UPDATE organizations 
SET subscription_plan = 'basic_monthly' 
WHERE subscription_plan = 'monthly';

UPDATE organizations 
SET subscription_plan = 'standard_annual' 
WHERE subscription_plan IN ('3_months', '6_months', 'annual', '1_year');

-- Handle any other invalid values - set to trial as safe default
UPDATE organizations 
SET subscription_plan = 'trial' 
WHERE subscription_plan NOT IN (
    'trial',
    'basic_monthly',
    'basic_annual',
    'standard_monthly',
    'standard_annual',
    'premium_monthly',
    'premium_annual'
);

-- ============================================================================
-- STEP 4: UPDATE subscription_tier BASED ON subscription_plan
-- ============================================================================
UPDATE organizations SET subscription_tier = 'trial' WHERE subscription_plan = 'trial';
UPDATE organizations SET subscription_tier = 'basic' WHERE subscription_plan LIKE 'basic_%';
UPDATE organizations SET subscription_tier = 'standard' WHERE subscription_plan LIKE 'standard_%';
UPDATE organizations SET subscription_tier = 'premium' WHERE subscription_plan LIKE 'premium_%';

-- Handle any remaining NULL tiers
UPDATE organizations SET subscription_tier = 'trial' WHERE subscription_tier IS NULL;

-- ============================================================================
-- STEP 5: ADD NEW CONSTRAINTS (data is now clean)
-- ============================================================================

-- Add subscription_plan constraint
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

-- Add subscription_tier constraint
ALTER TABLE organizations ADD CONSTRAINT organizations_subscription_tier_check 
CHECK (subscription_tier IN ('trial', 'basic', 'standard', 'premium'));

-- ============================================================================
-- STEP 6: CREATE OR REPLACE AUTO-UPDATE TRIGGER
-- ============================================================================
CREATE OR REPLACE FUNCTION update_subscription_tier()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.subscription_plan IS NULL OR NEW.subscription_plan = 'trial' THEN
        NEW.subscription_tier := 'trial';
    ELSIF NEW.subscription_plan LIKE 'basic_%' THEN
        NEW.subscription_tier := 'basic';
    ELSIF NEW.subscription_plan LIKE 'standard_%' THEN
        NEW.subscription_tier := 'standard';
    ELSIF NEW.subscription_plan LIKE 'premium_%' THEN
        NEW.subscription_tier := 'premium';
    ELSE
        NEW.subscription_tier := 'trial';
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Drop and recreate trigger
DROP TRIGGER IF EXISTS set_subscription_tier ON organizations;
CREATE TRIGGER set_subscription_tier
    BEFORE INSERT OR UPDATE OF subscription_plan ON organizations
    FOR EACH ROW
    EXECUTE FUNCTION update_subscription_tier();

-- ============================================================================
-- STEP 7: CREATE INDEXES FOR PERFORMANCE
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_organizations_subscription_plan ON organizations(subscription_plan);
CREATE INDEX IF NOT EXISTS idx_organizations_subscription_tier ON organizations(subscription_tier);

-- ============================================================================
-- STEP 8: VERIFY MIGRATION SUCCESS
-- ============================================================================
DO $$
DECLARE
    invalid_count INTEGER;
BEGIN
    -- Count any remaining invalid subscription_plan values
    SELECT COUNT(*) INTO invalid_count
    FROM organizations
    WHERE subscription_plan NOT IN (
        'trial', 'basic_monthly', 'basic_annual', 
        'standard_monthly', 'standard_annual', 
        'premium_monthly', 'premium_annual'
    );
    
    IF invalid_count > 0 THEN
        RAISE EXCEPTION 'Migration failed: % organizations have invalid subscription_plan values', invalid_count;
    END IF;
    
    RAISE NOTICE 'SUCCESS: All organizations have valid subscription_plan values';
END
$$;

COMMIT;

-- ============================================================================
-- POST-MIGRATION: Display current state
-- ============================================================================
SELECT 
    subscription_plan,
    subscription_tier,
    COUNT(*) as count
FROM organizations
GROUP BY subscription_plan, subscription_tier
ORDER BY subscription_plan;
