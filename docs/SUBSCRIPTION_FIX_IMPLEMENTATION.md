# Subscription Inconsistency Fix - Implementation Guide

## Changes Made

### 1. Activation API Route - `/app/api/super_admin/subscriptions/activate/route.ts`

**Problems Fixed:**
- ✅ Removed hardcoded `subscription_plan: "annual"`
- ✅ Now preserves the cooperative's ACTUAL selected plan
- ✅ Validates plan against SUBSCRIPTION_PLANS configuration
- ✅ Dynamically calculates duration from plan config
- ✅ Uses `planMonths` parameter sent from frontend (fallback to calculated)

**Key Changes:**
\`\`\`typescript
// BEFORE (BROKEN):
subscription_plan: "annual", // Always set to annual plan
const subscriptionEndDate = new Date()
subscriptionEndDate.setMonth(subscriptionEndDate.getMonth() + SUBSCRIPTION_MONTHS) // Fixed to 12

// AFTER (FIXED):
subscription_plan: currentPlan, // PRESERVE cooperative's actual selected plan
const durationMonths = planMonths || getSubscriptionDuration(currentPlan)
const subscriptionEndDate = new Date()
subscriptionEndDate.setMonth(subscriptionEndDate.getMonth() + durationMonths) // Dynamic
\`\`\`

**Activity Logging:**
Now captures actual plan details:
\`\`\`typescript
details: {
  plan: currentPlan,                    // e.g., "basic_monthly"
  plan_name: planDetails.name,          // e.g., "Basic - Monthly"
  price_naira: planDetails.priceNaira,  // e.g., 30000
  months: durationMonths,               // e.g., 1 (not hardcoded 12)
  // ... more details
}
\`\`\`

### 2. Subscription Management Component - `/components/owner/subscription-management.tsx`

**Problems Fixed:**
- ✅ Removed hardcoded "Annual Plan (1 Year)" text in card display
- ✅ Removed hardcoded "Annual Plan (1 Year)" in activation dialog
- ✅ Now displays actual plan name from SUBSCRIPTION_PLANS
- ✅ Shows actual plan price in Naira
- ✅ Shows actual plan duration (1 month, 12 months, etc.)

**Card Display Changes:**
\`\`\`typescript
// BEFORE:
<span className="font-semibold">Annual Plan (1 Year)</span>

// AFTER:
<span className="font-semibold">{SUBSCRIPTION_PLANS[org.subscription_plan]?.name}</span>
<span className="text-xs text-green-600">₦{SUBSCRIPTION_PLANS[org.subscription_plan]?.priceNaira.toLocaleString()}</span>
\`\`\`

**Activation Dialog Changes:**
\`\`\`typescript
// BEFORE:
<span className="font-medium">Annual Plan (1 Year)</span>  // Hardcoded
<span className="font-medium">BASIC MONTHLY</span>           // From data (conflicting!)

// AFTER:
<span className="font-medium">{SUBSCRIPTION_PLANS[selectedOrg?.subscription_plan]?.name}</span>
<span className="font-bold text-green-600">₦{SUBSCRIPTION_PLANS[selectedOrg?.subscription_plan]?.priceNaira.toLocaleString()}</span>
<span className="font-medium">{SUBSCRIPTION_PLANS[selectedOrg?.subscription_plan]?.durationMonths} month(s)</span>
\`\`\`

### 3. New Verification Script - `/scripts/verify_subscription_consistency.sql`

Provides tools to:
- Find organizations with INVALID subscription plans
- Check for temporal inconsistencies (e.g., 35-day monthly plans)
- Review activation audit logs for discrepancies
- View subscription distribution summary
- Provide manual fix templates

## Data Flow - Before vs After

### BEFORE (Broken):
\`\`\`
1. Cooperative selects: basic_monthly (₦30,000, 1 month)
2. Super admin activates
3. API IGNORES selection, forces: annual (invalid plan!)
4. Result: Invalid plan stored, display confusion
5. Display shows: "Annual Plan (1 Year)" + plan data showing "BASIC MONTHLY"
\`\`\`

### AFTER (Fixed):
\`\`\`
1. Cooperative selects: basic_monthly (₦30,000, 1 month)
2. Super admin activates
3. API PRESERVES: basic_monthly (valid plan!)
4. Result: Correct plan stored consistently
5. Display shows: "Basic - Monthly" (₦30,000, 1 month)
6. Expiry: +30 days (not +365 days)
\`\`\`

## Verification Steps

### 1. Check for Existing Invalid Data
\`\`\`sql
-- Run this query to find problems:
SELECT * FROM organizations
WHERE subscription_plan NOT IN (
  'trial', 'basic_monthly', 'basic_annual', 
  'standard_monthly', 'standard_annual',
  'premium_monthly', 'premium_annual'
);
\`\`\`

If results show `subscription_plan: 'annual'` or other invalid values:
- These need manual correction
- Use the provided verification script

### 2. Activate a Test Cooperative
1. Create a test cooperative (or use existing pending)
2. Select: "Premium - Annual" plan
3. Click Activate
4. Verify in database:
   \`\`\`sql
   SELECT id, name, subscription_plan, 
          subscription_start_date, subscription_end_date 
   FROM organizations 
   WHERE name = 'Test Cooperative';
   \`\`\`
5. Expected: `subscription_plan` = `'premium_annual'`
6. Expected: End date ≈ Start date + 365 days

### 3. Check Audit Logs
\`\`\`sql
SELECT * FROM staff_activity_logs
WHERE action = 'activate_subscription'
ORDER BY created_at DESC
LIMIT 10;
\`\`\`

Verify `details` column contains:
- `plan`: correct plan code (not "annual")
- `plan_name`: human-readable name
- `price_naira`: correct price
- `months`: correct duration

## Data Migration (If Needed)

### Identify Corrupted Records:
\`\`\`sql
SELECT COUNT(*) FROM organizations
WHERE subscription_plan = 'annual'
  AND subscription_status = 'active';
\`\`\`

### Fix Corrupted Records (MANUAL - Adjust based on context):
\`\`\`sql
-- Update invalid 'annual' plans to standard_annual
UPDATE organizations
SET subscription_plan = 'standard_annual'
WHERE subscription_plan = 'annual'
  AND subscription_status = 'active'
  AND (subscription_end_date::date - subscription_start_date::date) > 360;

-- Update invalid 'annual' plans to basic_annual (if lower tier)
UPDATE organizations
SET subscription_plan = 'basic_annual'  
WHERE subscription_plan = 'annual'
  AND subscription_status = 'active'
  AND (subscription_end_date::date - subscription_start_date::date) < 400;
\`\`\`

**⚠️ IMPORTANT**: Review each record individually before bulk updating. The fix script provides templates but you must verify context.

## Testing Checklist

After deployment, verify:

- [ ] Activate a "basic_monthly" plan → database shows "basic_monthly"
- [ ] Activate a "premium_annual" plan → database shows "premium_annual"
- [ ] Card display shows correct plan name from SUBSCRIPTION_PLANS
- [ ] Card display shows correct price in Naira
- [ ] Activation dialog shows correct plan name
- [ ] Activation dialog shows correct duration in months
- [ ] Audit log captures correct plan details
- [ ] Monthly plans expire in ~30 days (not 365)
- [ ] Annual plans expire in ~365 days
- [ ] No "annual" values appear in subscription_plan column
- [ ] Display consistency: no more "Annual Plan" + "BASIC MONTHLY" conflicts

## Preventing Future Issues

1. **Database Constraint**: Add CHECK constraint validation
   \`\`\`sql
   ALTER TABLE organizations
   ADD CONSTRAINT valid_subscription_plan
   CHECK (subscription_plan IN (
     'trial', 'basic_monthly', 'basic_annual',
     'standard_monthly', 'standard_annual',
     'premium_monthly', 'premium_annual'
   ));
   \`\`\`

2. **API Validation**: Import and validate against SUBSCRIPTION_PLANS:
   \`\`\`typescript
   if (!SUBSCRIPTION_PLANS[currentPlan]) {
     throw new Error(`Invalid plan: ${currentPlan}`);
   }
   \`\`\`

3. **Audit**: Log all plan changes with before/after values

4. **Testing**: Add unit tests for plan activation with different plan types

## Rollback Plan

If issues occur:

1. **Revert the route change** - Revert activation route to previous version
2. **Check logs** - Review what plans were forced into the system
3. **Use script** - Run verification script to identify corrupted records
4. **Manual fixes** - Update individual records back to correct plans
5. **Re-test** - Verify fix before re-deploying

## Support

If you encounter:
- Invalid plans in database → Use `verify_subscription_consistency.sql`
- Display inconsistencies → Check browser cache (hard refresh)
- API errors → Check server logs for validation error messages
- Expiry dates wrong → Verify plan duration in SUBSCRIPTION_PLANS

All changes maintain backward compatibility with existing valid data.
