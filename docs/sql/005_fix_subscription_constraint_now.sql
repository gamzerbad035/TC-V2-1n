-- ========================================================================
-- IMMEDIATE FIX: Subscription Constraint Error
-- ========================================================================
-- Problem: Database only allows '3_months', '6_months', '1_year'
--          But code uses 'annual' for N3,000,000 plan
-- Solution: Update constraint to include all valid subscription plans
-- 
-- HOW TO USE:
-- 1. Copy this entire file
-- 2. Paste into Supabase SQL Editor
-- 3. Click "Run" or press Ctrl+Enter
-- 4. Verify success with the verification query at the end
-- ========================================================================

-- Step 1: Fix subscription_plan constraint
-- ----------------------------------------
ALTER TABLE organizations 
DROP CONSTRAINT IF EXISTS organizations_subscription_plan_check;

ALTER TABLE organizations 
ADD CONSTRAINT organizations_subscription_plan_check 
CHECK (subscription_plan IS NULL OR subscription_plan IN (
    'trial',        -- Free 14-day trial
    'monthly',      -- N250,000/month
    '3_months',     -- N750,000/3 months
    '6_months',     -- N1,500,000/6 months
    'annual',       -- N3,000,000/year (PRIMARY PLAN)
    '1_year'        -- Alias for annual
));

COMMENT ON CONSTRAINT organizations_subscription_plan_check ON organizations IS 
'Allows trial, monthly, 3_months, 6_months, annual (N3,000,000/year), and 1_year subscription plans';

-- Step 2: Fix subscription_status constraint (CRITICAL FIX)
-- ----------------------------------------------------------
-- ERROR WAS: "violates check constraint organizations_subscription_status_check"
-- CAUSE: Code uses 'pending_payment' but constraint didn't allow it
-- FIX: Add 'pending_payment' and 'cancelled' to allowed values

ALTER TABLE organizations 
DROP CONSTRAINT IF EXISTS organizations_subscription_status_check;

ALTER TABLE organizations 
ADD CONSTRAINT organizations_subscription_status_check 
CHECK (subscription_status IN (
    'trial',            -- Free trial period
    'active',           -- Paid and active
    'expired',          -- Subscription ended
    'paused',           -- Temporarily paused
    'suspended',        -- Suspended due to payment
    'pending_payment',  -- ✅ ADDED - Used during self-registration
    'cancelled'         -- ✅ ADDED - Cancelled by user
));

COMMENT ON CONSTRAINT organizations_subscription_status_check ON organizations IS 
'Valid subscription statuses - FIXED to include pending_payment and cancelled';

-- Step 3: Normalize existing data (if any)
-- ----------------------------------------
-- Convert any existing '1_year' to 'annual' for consistency
UPDATE organizations 
SET subscription_plan = 'annual',
    updated_at = NOW()
WHERE subscription_plan = '1_year';

-- Set default subscription_status for any NULL values
UPDATE organizations 
SET subscription_status = 'pending_payment',
    updated_at = NOW()
WHERE subscription_status IS NULL;

-- ========================================================================
-- VERIFICATION
-- ========================================================================

-- Check 1: Verify constraints were updated
SELECT 
    '✓ Constraint Check' as test_name,
    conname AS constraint_name,
    pg_get_constraintdef(oid) AS constraint_definition
FROM pg_constraint 
WHERE conrelid = 'organizations'::regclass 
AND conname LIKE '%subscription%'
ORDER BY conname;

-- Check 2: Verify current subscription data
SELECT 
    '✓ Data Check' as test_name,
    subscription_plan,
    subscription_status,
    COUNT(*) as count
FROM organizations 
GROUP BY subscription_plan, subscription_status
ORDER BY count DESC;

-- Check 3: Test insert (will rollback - no data added)
DO $$
DECLARE
    test_result TEXT;
BEGIN
    BEGIN
        -- Try to insert with 'annual' plan
        INSERT INTO organizations (
            cooperative_id,
            name,
            slug,
            email,
            subscription_plan,
            subscription_status,
            status
        ) VALUES (
            'TEST_ANNUAL_001',
            'Test Annual Cooperative',
            'test-annual-001',
            'test@example.com',
            'annual',  -- This should work now!
            'active',
            'active'
        );
        
        test_result := '✓ SUCCESS: Can insert organization with annual plan';
        
        -- Rollback the test insert
        RAISE EXCEPTION 'Rolling back test insert';
    EXCEPTION
        WHEN OTHERS THEN
            IF SQLERRM LIKE '%Rolling back test insert%' THEN
                RAISE NOTICE '%', test_result;
            ELSE
                RAISE NOTICE '✗ FAILED: %', SQLERRM;
            END IF;
    END;
END $$;

-- ========================================================================
-- SUCCESS MESSAGE
-- ========================================================================

DO $$
BEGIN
    RAISE NOTICE '';
    RAISE NOTICE '========================================';
    RAISE NOTICE '✓ SUBSCRIPTION CONSTRAINT FIX COMPLETE';
    RAISE NOTICE '========================================';
    RAISE NOTICE '';
    RAISE NOTICE 'You can now create cooperatives with:';
    RAISE NOTICE '  • trial (Free trial)';
    RAISE NOTICE '  • monthly (N250,000/month)';
    RAISE NOTICE '  • 3_months (N750,000)';
    RAISE NOTICE '  • 6_months (N1,500,000)';
    RAISE NOTICE '  • annual (N3,000,000) ← PRIMARY PLAN';
    RAISE NOTICE '  • 1_year (N3,000,000)';
    RAISE NOTICE '';
    RAISE NOTICE 'Next steps:';
    RAISE NOTICE '  1. Try creating a cooperative via the UI';
    RAISE NOTICE '  2. Verify it uses the "annual" plan';
    RAISE NOTICE '  3. Check that subscription shows N3,000,000';
    RAISE NOTICE '';
END $$;
