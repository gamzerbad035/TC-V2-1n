-- Subscription Consistency Verification Script
-- This script identifies organizations with invalid subscription plans

-- VERIFICATION: Check for invalid subscription plans
SELECT 
  id,
  name,
  subscription_plan,
  subscription_status,
  subscription_start_date,
  subscription_end_date,
  created_at
FROM organizations
WHERE 
  subscription_plan IS NOT NULL
  AND subscription_plan NOT IN (
    'trial',
    'basic_monthly',
    'basic_annual', 
    'standard_monthly',
    'standard_annual',
    'premium_monthly',
    'premium_annual'
  )
ORDER BY created_at DESC;

-- VERIFICATION: Check for inconsistent subscription data
SELECT 
  id,
  name,
  subscription_plan,
  subscription_status,
  subscription_end_date,
  subscription_start_date,
  -- Check if expiry date makes sense for the plan
  CASE 
    WHEN subscription_plan LIKE '%monthly' AND DATE_PART('day', subscription_end_date::timestamp - subscription_start_date::timestamp) > 35 
      THEN 'WARNING: Monthly plan has 35+ day duration'
    WHEN subscription_plan LIKE '%annual' AND DATE_PART('day', subscription_end_date::timestamp - subscription_start_date::timestamp) < 360
      THEN 'WARNING: Annual plan has less than 360 day duration'
    ELSE 'OK'
  END AS duration_check
FROM organizations
WHERE subscription_plan IS NOT NULL
  AND subscription_start_date IS NOT NULL
  AND subscription_end_date IS NOT NULL
ORDER BY created_at DESC;

-- VERIFICATION: Check activation history in audit logs
SELECT 
  staff_activity_logs.id,
  staff_activity_logs.created_at,
  organizations.name,
  organizations.subscription_plan AS current_plan,
  staff_activity_logs.details->>'plan' AS logged_plan,
  staff_activity_logs.details->>'plan_name' AS logged_plan_name,
  staff_activity_logs.details->>'price_naira' AS logged_price,
  staff_activity_logs.details->>'months' AS logged_months
FROM staff_activity_logs
LEFT JOIN organizations ON organizations.id = staff_activity_logs.target_id
WHERE staff_activity_logs.action = 'activate_subscription'
  AND staff_activity_logs.target_type = 'organization'
ORDER BY staff_activity_logs.created_at DESC
LIMIT 50;

-- MANUAL FIX: If you find organizations with invalid plans like 'annual'
-- Update them to the correct plan based on their pricing/context
-- Example (UNCOMMENT AND EDIT AS NEEDED):
/*
UPDATE organizations
SET subscription_plan = 'standard_annual'
WHERE subscription_plan = 'annual'
  AND subscription_status = 'active';
*/

-- VERIFICATION: Summary of subscription distribution
SELECT 
  subscription_plan,
  subscription_status,
  COUNT(*) as count,
  COUNT(CASE WHEN subscription_status = 'active' THEN 1 END) as active_count
FROM organizations
WHERE subscription_plan IS NOT NULL
GROUP BY subscription_plan, subscription_status
ORDER BY subscription_plan, subscription_status;
