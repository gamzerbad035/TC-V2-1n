# Fix Subscription Plan Constraint Error

## Problem

When creating a new cooperative organization (via super_admin or self-registration), you may encounter:

\`\`\`
Error: new row for relation "organizations" violates check constraint "organizations_subscription_plan_check"
\`\`\`

## Cause

The database has a CHECK constraint that only allows specific subscription_plan values:
- Original: `('basic', 'premium', 'enterprise')`
- APIs use: `'annual'`

## Solution

Run the SQL migration script to update the constraint:

### Option 1: Via Supabase Dashboard

1. Go to your Supabase Dashboard
2. Navigate to **SQL Editor**
3. Copy and paste the contents of `scripts/006_update_subscription_plan_constraint.sql`
4. Click **Run**

### Option 2: Via v0 Script Runner

Run the script from the `scripts/006_update_subscription_plan_constraint.sql` file directly.

## Verification

After running the script, verify the constraint was updated:

\`\`\`sql
SELECT conname, pg_get_constraintdef(oid) as constraint_definition
FROM pg_constraint 
WHERE conname = 'organizations_subscription_plan_check';
\`\`\`

Expected output should include `'annual'` in the allowed values.

## Notes

- Both self-registration and admin-created cooperatives now use `'annual'` as the fixed subscription plan
- The constraint also accepts legacy values for backward compatibility: `'basic'`, `'premium'`, `'enterprise'`, `'3_months'`, `'6_months'`, `'1_year'`
