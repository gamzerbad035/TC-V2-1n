-- Fix Expired Trials Script
-- This script identifies and corrects trial organizations that should have expired
-- but are still marked as "trial" status

-- Step 1: Show organizations that will be affected (preview)
SELECT 
  id,
  name,
  cooperative_id,
  subscription_status,
  subscription_plan,
  subscription_start_date,
  subscription_end_date,
  CASE 
    WHEN subscription_end_date IS NULL THEN 'MISSING_END_DATE'
    WHEN subscription_end_date < NOW() THEN 'EXPIRED'
    ELSE 'STILL_VALID'
  END as diagnosis
FROM organizations
WHERE subscription_status = 'trial'
ORDER BY subscription_end_date ASC NULLS FIRST;

-- Step 2: Update organizations with expired trial dates to "expired" status
UPDATE organizations
SET 
  subscription_status = 'expired',
  updated_at = NOW()
WHERE 
  subscription_status = 'trial'
  AND subscription_end_date IS NOT NULL
  AND subscription_end_date < NOW();

-- Step 3: Fix organizations with missing subscription_end_date
-- Set their end date to 14 days after start, or if that's in the past, mark as expired
UPDATE organizations
SET 
  subscription_end_date = COALESCE(
    subscription_start_date + INTERVAL '14 days',
    created_at + INTERVAL '14 days'
  ),
  subscription_status = CASE 
    WHEN COALESCE(subscription_start_date, created_at) + INTERVAL '14 days' < NOW() 
    THEN 'expired'
    ELSE 'trial'
  END,
  updated_at = NOW()
WHERE 
  subscription_status = 'trial'
  AND subscription_end_date IS NULL;

-- Step 4: Verify the fix - show remaining trial organizations
SELECT 
  id,
  name,
  cooperative_id,
  subscription_status,
  subscription_plan,
  subscription_start_date,
  subscription_end_date,
  ROUND(EXTRACT(EPOCH FROM (subscription_end_date - NOW())) / 86400, 1) as days_remaining
FROM organizations
WHERE subscription_status = 'trial'
ORDER BY subscription_end_date ASC;

-- Step 5: Show organizations that were just expired
SELECT 
  id,
  name,
  cooperative_id,
  subscription_status,
  subscription_plan,
  subscription_end_date,
  updated_at
FROM organizations
WHERE 
  subscription_status = 'expired'
  AND updated_at >= NOW() - INTERVAL '5 minutes'
ORDER BY updated_at DESC;
