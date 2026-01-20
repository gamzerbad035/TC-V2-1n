# Subscription System Documentation

## Overview

CoopEasy uses a subscription-based pricing model with three tiers to provide cooperative management services.

## Subscription Plans

### Available Plans

| Plan | Duration | Price | Monthly Equivalent | Savings |
|------|----------|-------|-------------------|---------|
| 3 Months | 3 months | ₦45,000 | ₦15,000/month | - |
| 6 Months | 6 months | ₦80,000 | ₦13,333/month | ₦10,000 (11%) |
| 1 Year | 12 months | ₦150,000 | ₦12,500/month | ₦30,000 (17%) |

### Plan Values in Database

The subscription plans are stored in the database using the following values:
- `3_months` - 3 Months Plan
- `6_months` - 6 Months Plan  
- `1_year` - 1 Year Plan

## Database Schema

### Organizations Table - Subscription Fields

\`\`\`sql
subscription_plan TEXT CHECK (subscription_plan IN ('3_months', '6_months', '1_year'))
subscription_status TEXT CHECK (subscription_status IN ('trial', 'active', 'expired', 'paused', 'suspended'))
subscription_start_date TIMESTAMPTZ
subscription_end_date TIMESTAMPTZ
\`\`\`

### Check Constraint

The `subscription_plan` field has a CHECK constraint that only allows the three valid plan values:

\`\`\`sql
CHECK (subscription_plan IN ('3_months', '6_months', '1_year'))
\`\`\`

## Migration from Old System

If you have existing organizations with old subscription plan values (`monthly`, `yearly`, `basic`, `premium`, `enterprise`), run the migration script:

\`\`\`bash
# Run the migration script in Supabase SQL Editor or via psql
psql -h your-db-host -U your-user -d your-database -f scripts/update_subscription_plans.sql
\`\`\`

The migration script will:
1. Drop the old CHECK constraint
2. Add the new CHECK constraint with the updated values
3. Migrate existing data:
   - `monthly`, `basic` → `3_months`
   - `yearly`, `premium`, `enterprise` → `1_year`

## Subscription Lifecycle

### 1. Registration
When a cooperative registers, they select a subscription plan. The system:
- Calculates the subscription end date based on the selected plan
- Sets `subscription_status` to `trial`
- Sets `status` to `pending` (awaiting admin approval)

### 2. Approval
When a super admin approves a cooperative:
- `subscription_status` changes from `trial` to `active`
- `approved_at` timestamp is set
- The cooperative gains full access to the system

### 3. Active Subscription
During an active subscription:
- Cooperative has full access to all features
- System monitors the `subscription_end_date`
- Warning notifications sent 30 days before expiration

### 4. Expiration
When `subscription_end_date` passes:
- `subscription_status` automatically changes to `expired`
- Access to certain features may be restricted
- Admin receives expiration notifications

### 5. Renewal
To renew a subscription:
- Cooperative admin contacts support
- Payment is processed offline
- Super admin updates the subscription:
  - New `subscription_end_date` is calculated
  - `subscription_status` set back to `active`

## API Integration

### Creating a Cooperative with Subscription

\`\`\`typescript
const response = await fetch('/api/admin/create-cooperative', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    name: 'Cooperative Name',
    email: 'admin@coop.com',
    subscriptionPlan: '6_months', // Must be one of: 3_months, 6_months, 1_year
    // ... other fields
  })
})
\`\`\`

### Calculating End Date

\`\`\`typescript
import { calculateSubscriptionEndDate } from '@/lib/utils/subscription'

const startDate = new Date()
const plan = '6_months'
const endDate = calculateSubscriptionEndDate(startDate, plan)
\`\`\`

## UI Display

### Formatting Plan Names

Use the utility function to display subscription plan names:

\`\`\`typescript
import { getSubscriptionPlanLabel } from '@/lib/utils/subscription'

const label = getSubscriptionPlanLabel('3_months') // Returns: "3 Months"
\`\`\`

### Getting Plan Prices

\`\`\`typescript
function getPlanPrice(plan: string): string {
  switch (plan) {
    case '3_months': return '₦45,000'
    case '6_months': return '₦80,000'
    case '1_year': return '₦150,000'
    default: return 'N/A'
  }
}
\`\`\`

## Subscription Status Values

| Status | Description | Access Level |
|--------|-------------|--------------|
| `trial` | Initial status after registration | Limited access pending approval |
| `active` | Approved and within subscription period | Full access |
| `expired` | Subscription period has ended | Restricted access |
| `paused` | Temporarily suspended by admin | No access |
| `suspended` | Permanently suspended by admin | No access |

## Features by Status

### Active Subscription
- Full member management
- Loan processing and approvals
- Contribution tracking
- Financial reports
- Staff management
- All cooperative services

### Expired Subscription
- Read-only access to data
- Cannot add new members
- Cannot process new loans
- Cannot record contributions
- Renewal required for full access

### Trial Status
- Limited feature set
- Awaiting admin approval
- Can configure basic settings
- Cannot add members or process transactions

## Payment Processing

CoopEasy does not process payments directly. All subscription payments are handled offline:

1. Cooperative contacts support at `support@coopeasyapp.com`
2. Payment details and bank information provided
3. Cooperative makes payment via bank transfer
4. Support team verifies payment
5. Super admin updates subscription in system
6. Cooperative receives confirmation email

## Support Contact

For subscription-related inquiries:
- Email: support@coopeasyapp.com
- Include cooperative ID and organization name
- Specify subscription plan and duration required

## Technical Implementation

### TypeScript Types

\`\`\`typescript
interface Organization {
  subscription_plan?: "3_months" | "6_months" | "1_year"
  subscription_status: "trial" | "active" | "expired" | "paused" | "suspended"
  subscription_start_date?: string
  subscription_end_date?: string
}
\`\`\`

### Utility Functions

Available in `lib/utils/subscription.ts`:
- `getSubscriptionDuration(plan)` - Returns duration in months
- `calculateSubscriptionEndDate(startDate, plan)` - Calculates end date
- `isSubscriptionActive(endDate)` - Checks if subscription is still active
- `getSubscriptionPlanLabel(plan)` - Returns formatted plan name
- `getStatusColor(status)` - Returns Tailwind classes for status badge

## Testing

### Test Cases

1. **Registration with each plan**
   - Verify correct end date calculation
   - Verify status set to `trial`

2. **Plan expiration**
   - Mock system date beyond end date
   - Verify status changes to `expired`
   - Verify access restrictions applied

3. **Renewal**
   - Update subscription with new end date
   - Verify status returns to `active`
   - Verify full access restored

4. **Migration**
   - Test with old plan values
   - Run migration script
   - Verify data correctly migrated

## Troubleshooting

### Common Issues

**Error: "subscription_plan_check constraint violation"**
- Ensure you're using the correct plan values: `3_months`, `6_months`, or `1_year`
- Run the migration script if migrating from old system

**Subscription not activating after approval**
- Check `subscription_status` is set to `active`
- Verify `subscription_end_date` is in the future
- Check for any middleware blocking access

**Features not accessible after renewal**
- Verify `subscription_status` is `active`
- Clear browser cache and cookies
- Check middleware is not caching old status

## Future Enhancements

Potential improvements for the subscription system:
- Automated payment gateway integration
- Auto-renewal option
- Proration for mid-cycle upgrades
- Grace period after expiration
- Email reminders for expiration
- Usage-based pricing tiers
