# Troubleshooting Guide: Savings & Profile Authorization Issues

## Quick Reference

### Common Issues & Solutions

| Issue | Root Cause | Solution | Status |
|-------|-----------|----------|--------|
| "Unauthorized" error on savings creation | Missing RLS policies on wallet tables | ✅ Added RLS policies for member_wallets and transactions | **FIXED** |
| "Failed to update profile" message | API using regular client instead of admin | ✅ Updated to use admin client | **FIXED** |
| Wallet balance not updating | RLS blocking wallet updates | ✅ Updated APIs to use admin client for wallet ops | **FIXED** |
| Transaction not recorded | RLS blocking transaction inserts | ✅ Updated APIs to use admin client | **FIXED** |

---

## Issue 1: Unauthorized Error on Savings Creation

### Symptoms
- Member tries to enroll in a savings program
- Error message: "Unauthorized" or "Failed to enroll in program"
- Wallet balance not deducted
- No transaction recorded

### Root Cause Analysis
1. **Missing RLS Policies**: The `member_wallets` and `transactions` tables had Row Level Security (RLS) enabled but NO policies defined
2. **Regular Client Usage**: API endpoints used regular Supabase client which respects RLS
3. **Blocked Operations**: Without policies, all UPDATE and INSERT operations were blocked by default

### Solution Applied
✅ **Created RLS policies** in `/scripts/011_add_wallet_rls_policies.sql`:
- Members can view their own wallet
- Members can update their own wallet
- Members can insert their own transactions
- Organizations can view member wallets/transactions
- System (admin client) can manage all wallets/transactions

✅ **Updated API endpoints** to use admin client for wallet operations:
- `/app/api/member/savings-enrollments/route.ts` - Uses admin client for wallet updates
- `/app/api/member/savings-contributions/route.ts` - Uses admin client for wallet updates

### How to Test
\`\`\`bash
# 1. Login as a member
# 2. Navigate to Savings page
# 3. Try to enroll in a program with initial contribution
# Expected: Success, wallet balance deducted, transaction recorded

# 4. Add an additional contribution to existing enrollment
# Expected: Success, balance updated, contribution recorded
\`\`\`

---

## Issue 2: Failed to Update Profile

### Symptoms
- Member completes profile or updates profile
- Error message: "Failed to update profile"
- Profile changes not saved
- User stays on profile completion page

### Root Cause Analysis
1. **Regular Client Usage**: `/app/api/member/complete-profile/route.ts` used regular client
2. **RLS Policies**: While members table has "Members can update their own profile" policy, there may be edge cases or auth context issues
3. **Authentication Context**: Regular client might not have proper auth context in certain scenarios

### Solution Applied
✅ **Updated complete-profile API** to use admin client:
- Changed from `createClient()` to `createAdminClient()`
- Maintains session validation but bypasses RLS for reliable updates
- File: `/app/api/member/complete-profile/route.ts`

### How to Test
\`\`\`bash
# 1. Create a new member account or use existing incomplete profile
# 2. Navigate to profile completion page
# 3. Fill in: Full Name, Phone, Address
# 4. Submit the form
# Expected: Success message, redirected to dashboard

# 5. Update existing profile
# Expected: Changes saved successfully
\`\`\`

---

## Technical Details

### Database Schema

#### Member Wallets Table
\`\`\`sql
member_wallets
├── id (uuid, primary key)
├── member_id (uuid, foreign key to members)
├── organization_id (uuid, foreign key to organizations)
├── balance (numeric, default 0)
├── total_deposits (numeric, default 0)
├── total_withdrawals (numeric, default 0)
├── created_at (timestamp)
└── updated_at (timestamp)
\`\`\`

#### RLS Policies Applied
\`\`\`sql
-- Member Wallets
- "Members can view their own wallet" (SELECT)
- "Members can update their wallet" (UPDATE)
- "Organizations can view member wallets" (SELECT)
- "System can manage wallets" (ALL)

-- Transactions
- "Members can view their transactions" (SELECT)
- "Members can insert transactions" (INSERT)
- "Organizations can view member transactions" (SELECT)
- "System can manage transactions" (ALL)

-- Members Table
- "Members can view their own profile" (SELECT)
- "Members can update their own profile" (UPDATE)
- "Members can insert their own profile" (INSERT)
- "Admins can view members" (SELECT)
- "Admins can manage members" (ALL)
\`\`\`

### API Authentication Flow

#### Regular Client vs Admin Client

**Regular Client** (`createClient()`):
- Respects RLS policies
- Uses authenticated user context
- Suitable for read operations
- Limited by policy permissions

**Admin Client** (`createAdminClient()`):
- Bypasses RLS policies
- Full database access
- Used for system operations
- Requires careful authorization checks in application code

#### Where Each is Used

**Regular Client:**
- Reading member data
- Reading savings programs
- Reading enrollments
- Initial authentication checks

**Admin Client:**
- Updating wallet balances
- Recording transactions
- Updating member profiles
- Creating enrollments (wallet operations)
- Creating contributions (wallet operations)

---

## Verification Steps

### 1. Check RLS Policies
\`\`\`sql
-- Verify policies exist
SELECT tablename, policyname, cmd, roles
FROM pg_policies 
WHERE tablename IN ('member_wallets', 'transactions', 'members')
ORDER BY tablename, policyname;

-- Should return all policies listed above
\`\`\`

### 2. Test Wallet Operations
\`\`\`sql
-- Check wallet exists for member
SELECT id, member_id, balance 
FROM member_wallets 
WHERE member_id = 'YOUR_MEMBER_ID';

-- Check recent transactions
SELECT * FROM transactions 
WHERE member_id = 'YOUR_MEMBER_ID'
ORDER BY created_at DESC 
LIMIT 5;
\`\`\`

### 3. Test Profile Updates
\`\`\`sql
-- Check member profile
SELECT id, user_id, full_name, phone, address, profile_completed
FROM members
WHERE id = 'YOUR_MEMBER_ID';
\`\`\`

---

## Still Having Issues?

### Debug Checklist

1. **Check Authentication**
   - ✅ User is logged in
   - ✅ Session is valid
   - ✅ Member record exists in database

2. **Check Database State**
   - ✅ Wallet exists for member
   - ✅ Wallet has sufficient balance
   - ✅ Organization is active

3. **Check API Logs**
   - Check browser console for errors
   - Check Network tab for API responses
   - Look for specific error messages

4. **Check RLS Policies**
   - Verify policies are enabled on tables
   - Check policy definitions match expected
   - Ensure admin client is used for system operations

### Common Error Messages

| Error | Likely Cause | Check |
|-------|--------------|-------|
| "Unauthorized" | RLS policy blocking operation | Verify policies exist and match |
| "Insufficient wallet balance" | Not enough funds | Check wallet balance |
| "Failed to update profile" | Admin client not used | Check API uses admin client |
| "Wallet not found" | No wallet for member | Create wallet for member |
| "Member not found" | Invalid member ID | Verify member exists |

---

## Best Practices

### For Developers

1. **Always use admin client for system operations** that modify critical data (wallets, transactions, financial records)

2. **Validate authorization in application code** before using admin client - don't rely solely on RLS

3. **Log errors with context** to help troubleshooting:
   \`\`\`typescript
   console.error("[Savings Enrollment]", error, { memberId, programId, amount })
   \`\`\`

4. **Test with real data** to ensure RLS policies work as expected

5. **Use transactions** for complex operations that need to be atomic (enrollment + wallet update + transaction record)

### For Administrators

1. **Monitor failed operations** in application logs
2. **Verify member wallets exist** before enabling savings features
3. **Check RLS policies** after any database migration
4. **Test end-to-end flows** after updates

---

## Related Documentation

- [Authorization Fixes Document](./AUTHORIZATION_FIXES.md) - Detailed technical fixes
- [Savings Management System Specifications](./SAVINGS_MANAGEMENT_SYSTEM_SPECIFICATIONS.md) - Complete system documentation
- [Database Schema](../scripts/010_savings_programs_clean.sql) - Savings tables schema
- [Wallet RLS Policies](../scripts/011_add_wallet_rls_policies.sql) - RLS policy definitions

---

## Contact & Support

If issues persist after following this guide:
1. Check application logs for specific error messages
2. Verify database state matches expected
3. Review recent changes to API endpoints or database schema
4. Contact system administrator with error logs and reproduction steps
