# Subscription Constraint Fix - Applied Successfully ✅

## Issue Resolved
**Error:** `new row for relation "organizations" violates check constraint "organizations_subscription_status_check"`

## Root Cause
The database constraint for `subscription_status` was missing values that the application code uses:
- **Missing values:** `'pending_payment'`, `'cancelled'`
- **Code tried to insert:** `'pending_payment'` (used during cooperative self-registration)
- **Constraint only allowed:** `'trial'`, `'active'`, `'expired'`, `'paused'`, `'suspended'`

## Solution Applied
Updated the `organizations_subscription_status_check` constraint to include all required values.

### SQL Executed
\`\`\`sql
ALTER TABLE organizations DROP CONSTRAINT IF EXISTS organizations_subscription_status_check;
ALTER TABLE organizations ADD CONSTRAINT organizations_subscription_status_check 
CHECK (subscription_status IN ('trial', 'active', 'expired', 'paused', 'suspended', 'pending_payment', 'cancelled'));
\`\`\`

## Current Constraint State

### Subscription Plan (✅ Working)
\`\`\`sql
CHECK (subscription_plan IS NULL OR subscription_plan IN (
  'trial',
  'monthly', 
  '3_months',
  '6_months',
  'annual',      -- N3,000,000 per year
  '1_year'
))
\`\`\`

### Subscription Status (✅ Fixed)
\`\`\`sql
CHECK (subscription_status IN (
  'trial',
  'active',
  'expired',
  'paused',
  'suspended',
  'pending_payment',  -- ✅ Added
  'cancelled'         -- ✅ Added
))
\`\`\`

## Verification Test Results
✅ Test insert with `'annual'` plan and `'pending_payment'` status: **SUCCESS**

## How It Works Now

### Admin Creates Cooperative
\`\`\`typescript
// /app/api/admin/create-cooperative/route.ts
subscription_plan: "annual",        // N3,000,000/year ✅
subscription_status: "active"       // ✅ Allowed
\`\`\`

### Self-Registration
\`\`\`typescript
// /app/api/cooperative/register/route.ts
subscription_plan: "annual",        // N3,000,000/year ✅
subscription_status: "pending_payment"  // ✅ Now allowed
\`\`\`

### Super Admin Approval
\`\`\`typescript
// /app/api/super_admin/approvals/approve/route.ts
subscription_status: "pending_payment"  // ✅ Now allowed
\`\`\`

## Application Status Flow

\`\`\`
pending_payment → active → expired
                    ↓
              paused/suspended
                    ↓
                cancelled
\`\`\`

### Status Meanings
- **trial**: Free trial period (14 days)
- **pending_payment**: Awaiting payment verification
- **active**: Subscription paid and active
- **expired**: Subscription period ended
- **paused**: Temporarily paused by admin
- **suspended**: Suspended for non-payment or violations
- **cancelled**: Subscription cancelled

## Testing Instructions

### Test Cooperative Registration
1. Go to `/auth/register-org` or use the admin panel
2. Fill in cooperative details
3. Select "Annual Subscription" (N3,000,000)
4. Submit the form
5. **Expected:** ✅ Registration succeeds without constraint error

### Verify in Database
\`\`\`sql
-- Check recent registrations
SELECT 
    cooperative_id, 
    name, 
    subscription_plan, 
    subscription_status,
    created_at
FROM organizations 
ORDER BY created_at DESC 
LIMIT 5;
\`\`\`

## Related Code Files

| File | Subscription Status Used |
|------|-------------------------|
| `/app/api/admin/create-cooperative/route.ts` | `'active'` |
| `/app/api/cooperative/register/route.ts` | `'pending_payment'` |
| `/app/api/super_admin/approvals/approve/route.ts` | `'pending_payment'` |
| `/app/api/subscription/verify-payment/route.ts` | `'active'` |
| `/app/api/super_admin/subscriptions/activate/route.ts` | `'active'` |
| `/app/api/super_admin/subscriptions/deactivate/route.ts` | `'suspended'` |
| `/app/api/webhooks/paystack/subscription/route.ts` | `'active'` |

## Subscription Pricing

| Plan | Code | Price | Duration |
|------|------|-------|----------|
| Free Trial | `trial` | N0 | 14 days |
| Monthly | `monthly` | N250,000 | 30 days |
| Quarterly | `3_months` | N750,000 | 3 months |
| Semi-Annual | `6_months` | N1,500,000 | 6 months |
| **Annual** | **`annual`** | **N3,000,000** | **12 months** |
| 1 Year (Alias) | `1_year` | N3,000,000 | 12 months |

**Default Plan:** Annual at N3,000,000 per year

## Prevention Measures

To prevent similar issues in the future:

1. **Use TypeScript types** from `/lib/types.ts`
   \`\`\`typescript
   export type SubscriptionStatus = 
     | "trial" 
     | "active" 
     | "expired" 
     | "paused" 
     | "suspended" 
     | "pending_payment" 
     | "cancelled"
   \`\`\`

2. **Validate before insert** in API routes
3. **Keep constraints in sync** with code
4. **Run migration tests** before deployment

## Next Steps

1. ✅ Constraint is fixed and tested
2. ✅ Cooperative registration should work now
3. Test the registration flow end-to-end
4. Monitor for any related errors
5. Update system documentation if needed

## Support

If you encounter any issues:
1. Check the error message in console/logs
2. Verify database constraints: See `/docs/SUBSCRIPTION_SYSTEM_COMPLETE_GUIDE.md`
3. Run verification queries from this document
4. Review `/docs/sql/README_SUBSCRIPTION_FIX.md` for detailed troubleshooting

---

**Status:** ✅ Fixed and Verified  
**Date:** January 2026  
**Issue:** Constraint violation on subscription_status  
**Resolution:** Added 'pending_payment' and 'cancelled' to allowed values
