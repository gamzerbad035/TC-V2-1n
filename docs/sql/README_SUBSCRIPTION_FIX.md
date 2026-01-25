# Subscription Constraint Fix - Quick Start

## 🚨 The Problem

When creating a cooperative, you get this error:
\`\`\`
Error: violates check constraint "organizations_subscription_plan_check"
\`\`\`

**Root Cause:** The database constraint only allows `'3_months'`, `'6_months'`, `'1_year'`, but the application code tries to insert `'annual'` for the N3,000,000 subscription plan.

## ⚡ Quick Fix (30 seconds)

### Option 1: Run the Auto-Fix Script (Recommended)

1. Open **Supabase SQL Editor**
2. Copy the contents of `/docs/sql/005_fix_subscription_constraint_now.sql`
3. Paste and click **Run**
4. Done! ✓

### Option 2: Manual Quick Fix

Paste this into Supabase SQL Editor:

\`\`\`sql
ALTER TABLE organizations DROP CONSTRAINT IF EXISTS organizations_subscription_plan_check;
ALTER TABLE organizations ADD CONSTRAINT organizations_subscription_plan_check 
CHECK (subscription_plan IS NULL OR subscription_plan IN ('trial', 'monthly', '3_months', '6_months', 'annual', '1_year'));
\`\`\`

## 📚 Complete Documentation

For full system setup, troubleshooting, and advanced configuration:

- **Complete Guide:** `/docs/SUBSCRIPTION_SYSTEM_COMPLETE_GUIDE.md`
- **Quick Fix SQL:** `/docs/sql/005_fix_subscription_constraint_now.sql`
- **Full Schema:** `/docs/sql/002_complete_improved_schema.sql`
- **Advanced Setup:** `/docs/sql/004_subscription_system_fix.sql`

## 🎯 What Gets Fixed

| Before | After |
|--------|-------|
| ❌ Only allows: `'3_months'`, `'6_months'`, `'1_year'` | ✅ Allows: `'trial'`, `'monthly'`, `'3_months'`, `'6_months'`, `'annual'`, `'1_year'` |
| ❌ `'annual'` causes constraint violation | ✅ `'annual'` (N3,000,000/year) works perfectly |
| ❌ Cannot create cooperatives | ✅ Can create cooperatives with any valid plan |

## 💰 Subscription Plans

After the fix, these plans are available:

| Code | Name | Price | Duration |
|------|------|-------|----------|
| `trial` | Free Trial | ₦0 | 14 days |
| `monthly` | Monthly | ₦250,000 | 30 days |
| `3_months` | Quarterly | ₦750,000 | 90 days |
| `6_months` | Semi-Annual | ₦1,500,000 | 180 days |
| **`annual`** | **Annual (Primary)** | **₦3,000,000** | **365 days** |
| `1_year` | 1 Year (Alias) | ₦3,000,000 | 365 days |

## ✅ Verify the Fix

Run this in Supabase SQL Editor to confirm:

\`\`\`sql
SELECT conname, pg_get_constraintdef(oid) 
FROM pg_constraint 
WHERE conrelid = 'organizations'::regclass 
AND conname = 'organizations_subscription_plan_check';
\`\`\`

You should see `'annual'` in the list of allowed values.

## 🔧 Next Steps (Optional)

For a complete subscription system setup including:
- Subscription plans table with N3,000,000 pricing
- Payment tracking
- Super admin system
- Helper functions

See: `/docs/SUBSCRIPTION_SYSTEM_COMPLETE_GUIDE.md`

## 📞 Need Help?

If the fix doesn't work:
1. Check `/docs/SUBSCRIPTION_SYSTEM_COMPLETE_GUIDE.md` for detailed troubleshooting
2. Verify you're running the SQL in the correct Supabase project
3. Check for any typos in the SQL command

---

**Fix Version:** 1.0  
**Last Updated:** 2025-01-19  
**Estimated Fix Time:** < 1 minute
