# TrustCoop System Reset Guide

This guide outlines the process for resetting the TrustCoop system data and rebranding from CoopEasy to TrustCoop.

## Overview

The system reset involves:
1. Deleting all cooperative data (organizations, members, staff, loans, transactions)
2. Preserving super admin accounts and system settings
3. Updating all branding from CoopEasy to TrustCoop

## Database Reset Steps

### 1. Backup Current Database (CRITICAL)

Before running any deletion scripts, create a complete backup:

\`\`\`bash
# Using Supabase CLI
supabase db dump > backup-$(date +%Y%m%d).sql
\`\`\`

### 2. Run Reset Script

Execute the SQL reset script from the scripts folder:

\`\`\`sql
-- Located at: scripts/reset-system-data.sql
-- This can be run from the Supabase SQL editor or v0 scripts execution
\`\`\`

The script will delete data in the following order:
1. Member-related data (phone verifications, pins, custom data, notifications)
2. Financial data (transactions, wallets)
3. Loan data (repayments, deductions, loans, loan types)
4. Service applications and cooperative services
5. Staff activity logs and audit logs
6. Cooperative users and admins
7. Members
8. Organizations

### 3. Verify Deletion

After running the script, verify that all data has been removed:

\`\`\`sql
-- Run verification query
SELECT 'organizations' as table_name, COUNT(*) as remaining_records FROM organizations
UNION ALL
SELECT 'members', COUNT(*) FROM members
UNION ALL
SELECT 'cooperative_users', COUNT(*) FROM cooperative_users;
\`\`\`

Expected result: All counts should be 0 except for `super_admins` and `system_settings`.

## Branding Update

### Updated Components

The following files have been updated with TrustCoop branding:

1. **Super Admin Dashboard** (`app/auth/super_admin/page.tsx`)
   - Added TrustCoop logo
   - Updated page title and description
   - Changed primary color from green to navy blue (#000080)

2. **Owner Navigation** (`components/owner/owner-nav.tsx`)
   - Added TrustCoop logo
   - Updated brand name and colors

3. **Database Tables** (Preserved)
   - `super_admins` - Preserved for system access
   - `system_settings` - Preserved for system configuration

### Color Scheme Changes

Old (CoopEasy):
- Primary: Emerald/Green (#10b981)
- Accent: Cyan/Teal

New (TrustCoop):
- Primary: Navy Blue (#000080)
- Accent: Indigo (#6366f1)
- Logo: Deep Purple (#1a0c5b)

## Post-Reset Steps

1. **Verify Super Admin Access**
   - Login at: https://www.trustcoopapp.com/auth/login
   - Ensure super admin accounts are functional

2. **Test New Cooperative Registration**
   - Register a test cooperative
   - Verify approval workflow
   - Test cooperative admin login

3. **Check Member/Staff Portals**
   - Member login: https://www.trustcoopapp.com/member/login
   - Staff login: https://www.trustcoopapp.com/staff/login

4. **Verify Branding**
   - Confirm TrustCoop logo appears on all pages
   - Check color scheme consistency
   - Verify favicon and PWA icons

## Important Notes

### Data Relationships

The database has the following foreign key relationships:
- `members` → `organizations` (organization_id)
- `cooperative_users` → `organizations` (organization_id)
- `loans` → `members` (member_id)
- `transactions` → `member_wallets` (wallet_id)

The reset script handles these relationships by deleting in proper order (child tables first).

### What is Preserved

- `super_admins` table - For platform administration
- `system_settings` table - For system configuration
- Database schema and structure - Only data is deleted

### What is Deleted

- All organizations (cooperatives)
- All members
- All staff accounts (cooperative_users)
- All loans and repayments
- All transactions
- All wallets
- All service applications
- All audit logs and activity logs
- All notifications and broadcasts

## Rollback Procedure

If you need to rollback after reset:

1. Stop all application services
2. Restore from backup:
   \`\`\`bash
   psql -d your_database < backup-YYYYMMDD.sql
   \`\`\`
3. Restart application services
4. Verify data integrity

## Support

For issues or questions:
- Email: support@trustcoopapp.com
- Check logs with `[v0]` prefix for debugging information
