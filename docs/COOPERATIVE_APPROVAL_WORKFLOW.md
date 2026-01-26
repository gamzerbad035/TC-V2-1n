# Cooperative Approval Workflow Documentation

## Overview

This document explains the complete workflow that occurs when a super admin approves or rejects a cooperative application in the TrustCoop system.

---

## Problem Statement

**Before this fix**: When a super admin clicked "Approve" on a pending cooperative application, only the organization status was updated to "approved". No other actions occurred:
- ❌ No email sent to the cooperative
- ❌ No login credentials generated
- ❌ No admin account created
- ❌ No wallet initialized
- ❌ Cooperative couldn't login even after approval

**After this fix**: Comprehensive approval workflow with multiple automated actions.

---

## Approval Workflow (When Super Admin Clicks "Approve")

### Step 1: Validation
- Verify organization exists
- Check if already approved (prevent duplicate approval)
- Validate subscription plan

### Step 2: Generate Admin Credentials
\`\`\`typescript
const temporaryPassword = crypto.randomBytes(8).toString('hex')
// Creates a secure random 16-character password
\`\`\`

### Step 3: Create Auth User
Creates a Supabase Auth user for the cooperative admin:
\`\`\`typescript
await supabase.auth.admin.createUser({
  email: adminEmail,
  password: temporaryPassword,
  email_confirm: true,
  user_metadata: {
    full_name: org.name,
    role: 'cooperative_admin',
    organization_id: org.id,
    cooperative_id: org.cooperative_id
  }
})
\`\`\`

### Step 4: Calculate Subscription Dates
\`\`\`typescript
const subscriptionStartDate = new Date()
const subscriptionEndDate = calculateSubscriptionEndDate(
  subscriptionStartDate, 
  org.subscription_plan // e.g., 'annual' = 12 months
)
\`\`\`

### Step 5: Update Organization Status
\`\`\`sql
UPDATE organizations SET
  status = 'active',              -- Immediately active
  subscription_status = 'pending_payment',
  approved_at = NOW(),
  approved_by = 'super_admin',
  subscription_start_date = NOW(),
  subscription_end_date = NOW() + INTERVAL '1 year',
  admin_created = true
WHERE id = orgId
\`\`\`

### Step 6: Create Organization Admin Entry
\`\`\`sql
INSERT INTO organization_admins (
  organization_id,
  user_id,
  full_name,
  email,
  role,
  permissions,
  status
) VALUES (
  org.id,
  userId,
  org.name,
  adminEmail,
  'admin',
  '{
    "manage_members": true,
    "manage_loans": true,
    "manage_savings": true,
    "view_reports": true,
    "manage_settings": true,
    "manage_staff": true
  }',
  'active'
)
\`\`\`

### Step 7: Initialize Cooperative Wallet
\`\`\`sql
INSERT INTO cooperative_wallets (
  organization_id,
  balance_kobo,
  balance_naira,
  total_deposits_kobo,
  total_withdrawals_kobo,
  status
) VALUES (
  org.id,
  0,
  0,
  0,
  0,
  'active'
)
\`\`\`

### Step 8: Send Approval Email
Sends a professional welcome email with:
- Congratulations message
- Login credentials (email + temporary password)
- Cooperative ID
- Security warning to change password
- Getting started checklist
- Login button

**Email Template**: `cooperativeCredentials`

### Step 9: Audit Logging
\`\`\`sql
INSERT INTO staff_activity_logs (
  organization_id,
  action,
  action_category,
  target_type,
  target_id,
  target_name,
  details,
  is_platform_level
) VALUES (
  orgId,
  'cooperative_approved',
  'approval',
  'organization',
  orgId,
  org.name,
  '{
    "approvedBy": "super_admin",
    "credentialsSent": true,
    "walletInitialized": true,
    "adminCreated": true,
    "subscriptionEndDate": "2025-01-20T..."
  }',
  true
)
\`\`\`

### Step 10: Response
\`\`\`json
{
  "success": true,
  "data": { ...organizationData },
  "message": "Cooperative approved successfully. Login credentials sent to admin email.",
  "credentials": {
    "email": "coop@example.com",
    "passwordSent": true
  }
}
\`\`\`

---

## Rejection Workflow (When Super Admin Clicks "Reject")

### Step 1: Validation
- Verify organization exists
- Check if already rejected/approved
- Validate rejection reason is provided

### Step 2: Update Organization Status
\`\`\`sql
UPDATE organizations SET
  status = 'rejected',
  rejection_reason = 'Incomplete documentation...',
  rejected_by = 'super_admin',
  rejected_at = NOW()
WHERE id = orgId
\`\`\`

### Step 3: Send Rejection Email
Sends a professional but empathetic rejection email with:
- Thank you message
- Rejection reason (clearly stated)
- Contact information for questions
- Support email link

**Email Template**: `cooperativeRejected`

### Step 4: Audit Logging
\`\`\`sql
INSERT INTO staff_activity_logs (
  organization_id,
  action,
  action_category,
  details
) VALUES (
  orgId,
  'cooperative_rejected',
  'approval',
  '{
    "reason": "Incomplete documentation",
    "rejectedBy": "super_admin",
    "emailSent": true
  }'
)
\`\`\`

### Step 5: Response
\`\`\`json
{
  "success": true,
  "data": { ...organizationData },
  "message": "Cooperative application rejected. Notification sent to applicant."
}
\`\`\`

---

## Frontend Integration

### Approvals Table Component (`/components/owner/approvals-table.tsx`)

**Approval Handler**:
\`\`\`typescript
const handleApprove = async (orgId: string) => {
  setIsApproving(orgId)
  
  const response = await fetch("/api/super_admin/approvals/approve", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ orgId }),
  })
  
  if (response.ok) {
    toast({ title: "Approved", description: "Credentials sent to admin email" })
    // Remove from UI immediately
    setLocalOrgs(prev => prev.filter(org => org.id !== orgId))
    router.refresh()
  }
}
\`\`\`

**Rejection Handler**:
\`\`\`typescript
const handleRejectConfirm = async () => {
  const response = await fetch("/api/super_admin/approvals/reject", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ 
      orgId: selectedOrgId, 
      reason: rejectReason 
    }),
  })
  
  if (response.ok) {
    toast({ title: "Rejected", description: "Notification sent" })
    // Remove from UI
    setLocalOrgs(prev => prev.filter(org => org.id !== selectedOrgId))
  }
}
\`\`\`

---

## Database Schema Requirements

### organizations table
\`\`\`sql
-- Required columns for approval workflow
status TEXT CHECK (status IN ('pending', 'approved', 'active', 'rejected', 'paused', 'suspended'))
subscription_status TEXT
subscription_plan TEXT
subscription_start_date TIMESTAMPTZ
subscription_end_date TIMESTAMPTZ
approved_at TIMESTAMPTZ
approved_by TEXT
rejected_at TIMESTAMPTZ
rejected_by TEXT
rejection_reason TEXT
admin_created BOOLEAN
\`\`\`

### organization_admins table
\`\`\`sql
CREATE TABLE organization_admins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  role TEXT DEFAULT 'admin',
  permissions JSONB,
  status TEXT DEFAULT 'active',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
\`\`\`

### cooperative_wallets table
\`\`\`sql
CREATE TABLE cooperative_wallets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID UNIQUE REFERENCES organizations(id) ON DELETE CASCADE,
  balance_kobo BIGINT DEFAULT 0,
  balance_naira NUMERIC(15,2) GENERATED ALWAYS AS (balance_kobo / 100.0) STORED,
  total_deposits_kobo BIGINT DEFAULT 0,
  total_withdrawals_kobo BIGINT DEFAULT 0,
  status TEXT DEFAULT 'active',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
\`\`\`

---

## Email Templates

### Approval Email (`cooperativeCredentials`)
- **Subject**: `[TrustCoop] Welcome! Your Cooperative Has Been Approved`
- **Contains**:
  - Welcome message with celebration emoji
  - Login credentials table (email, cooperative ID, temporary password)
  - Security warning
  - Getting started checklist
  - Login button linking to `/auth/cooperative/login`

### Rejection Email (`cooperativeRejected`)
- **Subject**: `[TrustCoop] Cooperative Application Update`
- **Contains**:
  - Thank you message
  - Rejection reason in highlighted box
  - Contact information
  - Support email button
  - Professional closing

---

## Error Handling

### Non-Critical Errors (Continue Processing)
- Email sending failure (logged but doesn't fail approval)
- Wallet creation error (logged)
- Activity logging error

### Critical Errors (Fail Approval)
- Organization not found
- Organization already approved
- Database update failure
- Auth user creation failure (unless user exists)

### Error Responses
\`\`\`json
{
  "error": "Descriptive error message",
  "details": "Additional context for debugging"
}
\`\`\`

---

## Testing Checklist

### Approval Testing
- [ ] Super admin can approve pending cooperative
- [ ] Organization status changes to "active"
- [ ] Auth user is created in Supabase
- [ ] organization_admins entry is created
- [ ] cooperative_wallets entry is created
- [ ] Approval email is sent with correct credentials
- [ ] Activity is logged
- [ ] Cooperative can login with credentials
- [ ] Cannot approve already approved cooperative
- [ ] Cannot approve rejected cooperative

### Rejection Testing
- [ ] Super admin can reject pending cooperative with reason
- [ ] Organization status changes to "rejected"
- [ ] Rejection reason is stored
- [ ] Rejection email is sent
- [ ] Activity is logged
- [ ] Cannot reject already rejected cooperative
- [ ] Cannot reject approved cooperative
- [ ] Rejection reason is required

---

## Environment Variables Required

\`\`\`bash
# Email Service (Resend)
RESEND_API_KEY=re_...

# Site URL
NEXT_PUBLIC_SITE_URL=https://trustcoopapp.com

# Supabase
NEXT_PUBLIC_SUPABASE_URL=https://...
SUPABASE_SERVICE_ROLE_KEY=...
\`\`\`

---

## API Endpoints

### POST /api/super_admin/approvals/approve
**Request**:
\`\`\`json
{
  "orgId": "uuid",
  "approvedBy": "super_admin_id" // optional
}
\`\`\`

**Response** (Success):
\`\`\`json
{
  "success": true,
  "data": { ...organizationData },
  "message": "Cooperative approved successfully. Login credentials sent to admin email.",
  "credentials": {
    "email": "coop@example.com",
    "passwordSent": true
  }
}
\`\`\`

### POST /api/super_admin/approvals/reject
**Request**:
\`\`\`json
{
  "orgId": "uuid",
  "reason": "Detailed rejection reason",
  "rejectedBy": "super_admin_id" // optional
}
\`\`\`

**Response** (Success):
\`\`\`json
{
  "success": true,
  "data": { ...organizationData },
  "message": "Cooperative application rejected. Notification sent to applicant."
}
\`\`\`

---

## Security Considerations

1. **Temporary Passwords**: 16-character random hex strings
2. **Password Change Required**: Email warns users to change password
3. **Email Confirmation**: Auto-confirmed during approval
4. **Audit Trail**: All approvals/rejections logged
5. **Role-Based Access**: Only super admins can approve
6. **Idempotency**: Cannot approve/reject twice

---

## Future Enhancements

1. **SMS Notifications**: Send SMS alongside email
2. **Admin Notes**: Allow super admin to add notes during approval
3. **Bulk Approval**: Approve multiple cooperatives at once
4. **Approval Templates**: Pre-defined rejection reasons
5. **Notification Preferences**: Let cooperatives choose notification channels
6. **Approval Conditions**: Require payment before full activation
7. **Trial Period**: Automatic trial period management

---

## Related Files

- `/app/api/super_admin/approvals/approve/route.ts` - Approval API
- `/app/api/super_admin/approvals/reject/route.ts` - Rejection API
- `/app/auth/super_admin/approvals/page.tsx` - Approvals dashboard
- `/components/owner/approvals-table.tsx` - Approvals UI component
- `/lib/email.tsx` - Email templates
- `/lib/utils/subscription.ts` - Subscription calculations
- `/docs/SUPER_ADMIN_AUTH_SYSTEM.md` - Super admin authentication
- `/docs/sql/006_create_super_admin_tables.sql` - Database schema

---

## Support

For issues or questions about the approval workflow:
1. Check the debug logs with `[v0]` prefix
2. Verify all environment variables are set
3. Ensure database tables exist
4. Check Supabase Auth dashboard for user creation
5. Review activity logs in `staff_activity_logs` table
