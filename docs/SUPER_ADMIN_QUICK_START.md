# Super Admin Quick Start Guide

Get your super admin account up and running in 5 minutes.

---

## Prerequisites

- Access to Supabase Dashboard
- Access to Vercel Dashboard (or local .env.local file)
- Node.js installed (for generating secrets)

---

## Step 1: Generate Secrets (2 minutes)

Run this command in your terminal:

\`\`\`bash
node scripts/generate-secrets.js
\`\`\`

You'll get output like:

\`\`\`
SUPER_ADMIN_JWT_SECRET=abc123def456...
SUPER_ADMIN_MFA_ENABLED=false
MFA_SECRET=xyz789...
\`\`\`

**Copy these - you'll need them in Step 2**

---

## Step 2: Add Environment Variables (1 minute)

### Option A: Vercel (Production)

1. Go to: https://vercel.com/[your-project]/settings/environment-variables
2. Click "Add New"
3. Add each variable:
   - Key: `SUPER_ADMIN_JWT_SECRET`
   - Value: [paste from Step 1]
   - Environments: Check all (Production, Preview, Development)
4. Click "Save"
5. Redeploy your app

### Option B: Local Development

Create `.env.local` in project root:

\`\`\`bash
# .env.local
SUPER_ADMIN_JWT_SECRET=your_generated_secret_here
SUPER_ADMIN_MFA_ENABLED=false
\`\`\`

Restart your dev server: `npm run dev`

---

## Step 3: Create Database Tables (1 minute)

1. Go to Supabase Dashboard
2. Navigate to: **SQL Editor**
3. Click: **New Query**
4. Copy and paste: `/docs/sql/006_create_super_admin_tables.sql`
5. Click: **Run** (or press Cmd/Ctrl + Enter)

You should see: `SUCCESS: super_admins table created`

---

## Step 4: Create Super Admin User (1 minute)

### Part A: Create Auth User

1. In Supabase Dashboard, go to: **Authentication** → **Users**
2. Click: **Add User** → **Create new user**
3. Enter:
   - Email: `admin@yourdomain.com`
   - Password: `YourSecurePassword123!`
4. Click: **Create User**
5. **Copy the User ID** (UUID) - looks like: `a1b2c3d4-...`

### Part B: Make Them a Super Admin

Go back to **SQL Editor** and run:

\`\`\`sql
-- Replace YOUR-USER-ID-HERE with the UUID from Part A
INSERT INTO super_admins (user_id, full_name, email, phone, role, status)
VALUES (
    'YOUR-USER-ID-HERE'::uuid,  -- ⚠️ REPLACE THIS
    'System Administrator',
    'admin@yourdomain.com',     -- Same email from Part A
    '+234800000000',            -- Your phone number
    'super_admin',
    'active'
);
\`\`\`

Or use the helper function:

\`\`\`sql
SELECT * FROM create_super_admin_from_auth_user(
    'admin@yourdomain.com',
    'System Administrator',
    '+234800000000'
);
\`\`\`

---

## Step 5: Test Login (30 seconds)

1. Navigate to: `https://yourdomain.com/auth/super_admin/login`
2. Enter your email and password
3. Click "Sign In"
4. You should be redirected to: `/auth/super_admin` dashboard

**Success!** You now have a working super admin account.

---

## Verification Checklist

- [ ] Secrets generated and added to environment variables
- [ ] Database tables created (super_admins, super_admin_audit_logs)
- [ ] Super admin user created in auth.users
- [ ] Super admin entry created in super_admins table
- [ ] Successfully logged in at `/auth/super_admin/login`
- [ ] Can access dashboard at `/auth/super_admin`

---

## What's Next?

### Create Additional Super Admins

\`\`\`sql
-- Method 1: Using helper function (easier)
SELECT * FROM create_super_admin_from_auth_user(
    'another@admin.com',
    'Another Admin',
    '+234800000001'
);

-- Method 2: Manual insert
INSERT INTO super_admins (user_id, full_name, email, role, status)
VALUES (
    'user-uuid-here'::uuid,
    'Admin Name',
    'admin@email.com',
    'super_admin',
    'active'
);
\`\`\`

### Enable MFA (Optional but Recommended)

1. Set environment variable:
   \`\`\`
   SUPER_ADMIN_MFA_ENABLED=true
   MFA_SECRET=your_mfa_secret_from_step_1
   \`\`\`

2. Enable for specific user:
   \`\`\`sql
   UPDATE super_admins
   SET mfa_enabled = true
   WHERE email = 'admin@yourdomain.com';
   \`\`\`

3. On next login, user will be prompted to set up authenticator app

### View Audit Logs

\`\`\`sql
-- Recent login attempts
SELECT * FROM super_admin_audit_logs 
WHERE action LIKE '%login%'
ORDER BY created_at DESC 
LIMIT 10;

-- All super admin activities
SELECT 
    sa.full_name,
    sal.action,
    sal.status,
    sal.created_at
FROM super_admin_audit_logs sal
JOIN super_admins sa ON sal.super_admin_id = sa.id
ORDER BY sal.created_at DESC
LIMIT 20;
\`\`\`

---

## Troubleshooting

### "SUPER_ADMIN_JWT_SECRET is not configured"

- Check that the environment variable is set
- Restart your dev server (local) or redeploy (Vercel)
- Verify spelling: `SUPER_ADMIN_JWT_SECRET` (not `SUPER_ADMIN_JWT_SECRETS`)

### "Invalid credentials"

- Verify email exists in both `auth.users` and `super_admins` tables
- Check account status is 'active':
  \`\`\`sql
  SELECT email, status FROM super_admins WHERE email = 'your@email.com';
  \`\`\`

### "User not found in auth.users"

- Create the user first in Supabase Dashboard (Authentication → Users)
- Then add them to super_admins table

### Can't access dashboard after login

- Clear browser cookies
- Try logout: `https://yourdomain.com/api/super_admin/logout`
- Login again

---

## Complete Documentation

For detailed information, see:

- **Full Setup Guide**: `/docs/SUPER_ADMIN_SETUP_GUIDE.md`
- **Authentication System**: `/docs/SUPER_ADMIN_AUTH_SYSTEM.md`
- **Database Schema**: `/docs/sql/006_create_super_admin_tables.sql`

---

## Support

If you encounter issues:

1. Check the troubleshooting section above
2. Review `/docs/SUPER_ADMIN_SETUP_GUIDE.md` for detailed solutions
3. Check Supabase logs in dashboard
4. Review audit logs for error details

---

**Time to Complete:** ~5 minutes  
**Difficulty:** Easy  
**Last Updated:** 2024
