# Subscription Plan Fix

## Problem
The `organizations` table had a CHECK constraint that was allowing different values across different SQL scripts, causing registration failures.

## Solution
Standardized the subscription plan to use only `'annual'` as the fixed N3,000,000 annual subscription.

## Database Migration
Run the following SQL script to fix the constraint:

\`\`\`sql
-- scripts/005_fix_subscription_plan_constraint.sql
ALTER TABLE organizations 
DROP CONSTRAINT IF EXISTS organizations_subscription_plan_check;

ALTER TABLE organizations 
ADD CONSTRAINT organizations_subscription_plan_check 
CHECK (subscription_plan IN ('annual'));

UPDATE organizations 
SET subscription_plan = 'annual' 
WHERE subscription_plan IS NULL 
   OR subscription_plan NOT IN ('annual');
\`\`\`

## Code Changes
- `app/api/cooperative/register/route.ts`: Now always sets `subscription_plan` to `'annual'`
- `app/api/admin/create-cooperative/route.ts`: Already was using `'annual'` - no change needed

## Testing
After running the SQL script:
1. Try registering a new cooperative via self-registration
2. Try creating a cooperative via super admin dashboard
3. Both should now work without constraint violations
