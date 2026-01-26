# Super Admin Setup Guide

This guide will walk you through setting up super admin authentication, including creating super admins and configuring Multi-Factor Authentication (MFA).

---

## Table of Contents

1. [Environment Variables Setup](#1-environment-variables-setup)
2. [Database Setup](#2-database-setup)
3. [Creating Super Admin Users](#3-creating-super-admin-users)
4. [Configuring MFA (Optional)](#4-configuring-mfa-optional)
5. [Testing the Setup](#5-testing-the-setup)
6. [Troubleshooting](#6-troubleshooting)

---

## 1. Environment Variables Setup

### Required Variables

Add these environment variables to your Vercel project or `.env.local` file:

\`\`\`bash
# Supabase (Already configured)
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key

# Super Admin JWT Secret (REQUIRED)
# Generate with: openssl rand -base64 32
SUPER_ADMIN_JWT_SECRET=your_super_admin_jwt_secret_here

# MFA Configuration (OPTIONAL - only if you want MFA)
SUPER_ADMIN_MFA_ENABLED=false  # Set to 'true' to enable MFA
MFA_SECRET=your_mfa_secret_here  # Only needed if MFA is enabled
\`\`\`

### How to Generate Secrets

#### Option 1: Using OpenSSL (Recommended)
\`\`\`bash
# Generate JWT Secret
openssl rand -base64 32

# Generate MFA Secret
openssl rand -hex 32
\`\`\`

#### Option 2: Using Node.js
\`\`\`javascript
// Run in Node.js console or create a script
const crypto = require('crypto');

// JWT Secret
console.log('SUPER_ADMIN_JWT_SECRET=' + crypto.randomBytes(32).toString('base64'));

// MFA Secret
console.log('MFA_SECRET=' + crypto.randomBytes(32).toString('hex'));
\`\`\`

#### Option 3: Using Online Tool
Visit: https://generate-secret.vercel.app/32

### Setting Environment Variables in Vercel

1. Go to your Vercel project dashboard
2. Navigate to **Settings** → **Environment Variables**
3. Add each variable:
   - Key: `SUPER_ADMIN_JWT_SECRET`
   - Value: Your generated secret
   - Environment: Production, Preview, Development
4. Click **Save**
5. Redeploy your application

---

## 2. Database Setup

### Create super_admins Table

Run this SQL in Supabase SQL Editor:

\`\`\`sql
-- Create super_admins table
CREATE TABLE IF NOT EXISTS super_admins (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    phone TEXT,
    role TEXT DEFAULT 'super_admin' CHECK (role IN ('super_admin', 'admin', 'support')),
    status TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended')),
    permissions JSONB DEFAULT '{
        "manage_cooperatives": true,
        "manage_subscriptions": true,
        "manage_staff": true,
        "view_reports": true,
        "send_broadcasts": true,
        "system_settings": true
    }'::jsonb,
    mfa_enabled BOOLEAN DEFAULT false,
    mfa_secret TEXT,
    backup_codes TEXT[],
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    last_login TIMESTAMPTZ,
    login_count INTEGER DEFAULT 0
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_super_admins_user_id ON super_admins(user_id);
CREATE INDEX IF NOT EXISTS idx_super_admins_email ON super_admins(email);
CREATE INDEX IF NOT EXISTS idx_super_admins_status ON super_admins(status);

-- Create audit log table for super admin actions
CREATE TABLE IF NOT EXISTS super_admin_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    super_admin_id UUID REFERENCES super_admins(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    details JSONB,
    ip_address TEXT,
    user_agent TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_super_admin_audit_logs_admin ON super_admin_audit_logs(super_admin_id);
CREATE INDEX IF NOT EXISTS idx_super_admin_audit_logs_created ON super_admin_audit_logs(created_at DESC);

-- Create function to update updated_at
CREATE OR REPLACE FUNCTION update_super_admin_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger
DROP TRIGGER IF EXISTS update_super_admins_updated_at ON super_admins;
CREATE TRIGGER update_super_admins_updated_at
    BEFORE UPDATE ON super_admins
    FOR EACH ROW
    EXECUTE FUNCTION update_super_admin_updated_at();

-- Verify tables were created
SELECT 'super_admins table created successfully' AS status
WHERE EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'super_admins');
\`\`\`

---

## 3. Creating Super Admin Users

### Step 1: Create User in Supabase Auth

You have two options:

#### Option A: Via Supabase Dashboard (Easier)
1. Go to Supabase Dashboard
2. Navigate to **Authentication** → **Users**
3. Click **Add User** → **Create new user**
4. Enter email and password
5. **Important:** Copy the User ID (UUID) that's generated
6. The user will receive a confirmation email

#### Option B: Via SQL (Manual)
\`\`\`sql
-- This creates a user directly (bypass email confirmation)
-- Replace the email and password
INSERT INTO auth.users (
    instance_id,
    id,
    aud,
    role,
    email,
    encrypted_password,
    email_confirmed_at,
    confirmation_token,
    recovery_token,
    email_change_token_new,
    email_change,
    raw_app_meta_data,
    raw_user_meta_data,
    is_super_admin,
    created_at,
    updated_at,
    last_sign_in_at,
    confirmed_at
) VALUES (
    '00000000-0000-0000-0000-000000000000',
    gen_random_uuid(),
    'authenticated',
    'authenticated',
    'admin@yourdomain.com',  -- Replace with actual email
    crypt('YourSecurePassword123!', gen_salt('bf')),  -- Replace with actual password
    NOW(),
    '',
    '',
    '',
    '',
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{}'::jsonb,
    false,
    NOW(),
    NOW(),
    NOW(),
    NOW()
)
RETURNING id;  -- Copy this User ID
\`\`\`

### Step 2: Add User to super_admins Table

After creating the auth user, add them to super_admins:

\`\`\`sql
-- Replace USER_ID with the UUID from Step 1
INSERT INTO super_admins (
    user_id,
    full_name,
    email,
    phone,
    role,
    status,
    permissions
) VALUES (
    'YOUR-USER-ID-HERE'::uuid,  -- ⚠️ REPLACE THIS
    'System Administrator',
    'admin@yourdomain.com',     -- Same email as auth user
    '+234800000000',            -- Optional phone number
    'super_admin',
    'active',
    '{
        "manage_cooperatives": true,
        "manage_subscriptions": true,
        "manage_staff": true,
        "view_reports": true,
        "send_broadcasts": true,
        "system_settings": true,
        "approve_registrations": true,
        "manage_payments": true
    }'::jsonb
);

-- Verify the super admin was created
SELECT 
    sa.id,
    sa.full_name,
    sa.email,
    sa.role,
    sa.status,
    u.email as auth_email,
    sa.created_at
FROM super_admins sa
JOIN auth.users u ON sa.user_id = u.id
WHERE sa.email = 'admin@yourdomain.com';  -- Replace with your email
\`\`\`

### Quick Script: Create Multiple Super Admins

\`\`\`sql
-- Function to quickly create a super admin
CREATE OR REPLACE FUNCTION create_super_admin(
    p_email TEXT,
    p_full_name TEXT,
    p_phone TEXT DEFAULT NULL,
    p_role TEXT DEFAULT 'super_admin'
)
RETURNS TABLE(user_id UUID, super_admin_id UUID, message TEXT) AS $$
DECLARE
    v_user_id UUID;
    v_super_admin_id UUID;
BEGIN
    -- Check if user already exists in auth
    SELECT id INTO v_user_id FROM auth.users WHERE email = p_email;
    
    IF v_user_id IS NULL THEN
        RETURN QUERY SELECT NULL::UUID, NULL::UUID, 'Error: User not found in auth.users. Create user first via Supabase Dashboard.'::TEXT;
        RETURN;
    END IF;
    
    -- Check if already a super admin
    IF EXISTS (SELECT 1 FROM super_admins WHERE user_id = v_user_id) THEN
        RETURN QUERY SELECT v_user_id, NULL::UUID, 'Error: User is already a super admin.'::TEXT;
        RETURN;
    END IF;
    
    -- Create super admin
    INSERT INTO super_admins (user_id, full_name, email, phone, role, status)
    VALUES (v_user_id, p_full_name, p_email, p_phone, p_role, 'active')
    RETURNING id INTO v_super_admin_id;
    
    RETURN QUERY SELECT v_user_id, v_super_admin_id, 'Success: Super admin created.'::TEXT;
END;
$$ LANGUAGE plpgsql;

-- Usage example:
-- First create user in Supabase Dashboard, then:
SELECT * FROM create_super_admin('admin@yourdomain.com', 'John Doe', '+234800000000');
\`\`\`

---

## 4. Configuring MFA (Optional)

### Enable MFA for Super Admins

MFA adds an extra layer of security. It's optional but highly recommended for production.

#### Step 1: Enable MFA in Environment Variables

\`\`\`bash
SUPER_ADMIN_MFA_ENABLED=true
MFA_SECRET=your_generated_secret_here
\`\`\`

#### Step 2: Enable MFA for Specific Super Admin

\`\`\`sql
-- Enable MFA for a super admin
UPDATE super_admins
SET 
    mfa_enabled = true,
    mfa_secret = 'generate_per_user_secret_here',  -- Use authenticator app secret
    backup_codes = ARRAY[
        'BACKUP-CODE-1',
        'BACKUP-CODE-2',
        'BACKUP-CODE-3',
        'BACKUP-CODE-4',
        'BACKUP-CODE-5'
    ]
WHERE email = 'admin@yourdomain.com';
\`\`\`

#### Step 3: Generate QR Code for User

You can generate a QR code using a service like Google Authenticator or Authy:

\`\`\`javascript
// Example QR code data format
const qrData = `otpauth://totp/TrustCoop:admin@yourdomain.com?secret=${mfa_secret}&issuer=TrustCoop`;
\`\`\`

### Testing MFA

1. Scan QR code with authenticator app
2. Login with email/password
3. Enter 6-digit code from app
4. Should see successful login

---

## 5. Testing the Setup

### Test Login Flow

1. Navigate to: `https://yourdomain.com/auth/super_admin/login`
2. Enter email and password
3. If MFA enabled, enter 6-digit code
4. Should redirect to: `/auth/super_admin`

### Test API Endpoints

\`\`\`bash
# Test login
curl -X POST https://yourdomain.com/api/super_admin/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@yourdomain.com",
    "password": "YourPassword123!"
  }'

# Test MFA verification (if enabled)
curl -X POST https://yourdomain.com/api/super_admin/verify-mfa \
  -H "Content-Type: application/json" \
  -d '{
    "tempToken": "temp_token_from_login",
    "code": "123456"
  }'
\`\`\`

### Verify Database

\`\`\`sql
-- Check super admin exists
SELECT * FROM super_admins WHERE email = 'admin@yourdomain.com';

-- Check recent audit logs
SELECT * FROM super_admin_audit_logs 
ORDER BY created_at DESC 
LIMIT 10;

-- Check login count
SELECT full_name, email, login_count, last_login
FROM super_admins
WHERE status = 'active';
\`\`\`

---

## 6. Troubleshooting

### Issue: "SUPER_ADMIN_JWT_SECRET is not configured"

**Solution:**
- Ensure `SUPER_ADMIN_JWT_SECRET` is added to your environment variables
- Restart your development server or redeploy on Vercel
- Check spelling and capitalization

### Issue: "Invalid credentials"

**Solutions:**
1. Verify email exists in `auth.users`
   \`\`\`sql
   SELECT id, email FROM auth.users WHERE email = 'your@email.com';
   \`\`\`

2. Verify user exists in `super_admins`
   \`\`\`sql
   SELECT * FROM super_admins WHERE email = 'your@email.com';
   \`\`\`

3. Check account status
   \`\`\`sql
   SELECT email, status FROM super_admins WHERE email = 'your@email.com';
   \`\`\`

4. Reset password in Supabase Dashboard

### Issue: "MFA code invalid"

**Solutions:**
1. Check time sync on device (MFA codes are time-based)
2. Verify MFA is enabled:
   \`\`\`sql
   SELECT email, mfa_enabled FROM super_admins WHERE email = 'your@email.com';
   \`\`\`
3. Use backup code if available
4. Disable MFA temporarily:
   \`\`\`sql
   UPDATE super_admins SET mfa_enabled = false WHERE email = 'your@email.com';
   \`\`\`

### Issue: Can't access super admin dashboard

**Solutions:**
1. Clear browser cookies
2. Check session:
   \`\`\`javascript
   // In browser console on dashboard page
   document.cookie
   \`\`\`
3. Try logout and login again
4. Check audit logs for errors:
   \`\`\`sql
   SELECT * FROM super_admin_audit_logs 
   WHERE action LIKE '%login%' 
   ORDER BY created_at DESC 
   LIMIT 5;
   \`\`\`

---

## Quick Reference

### Default Super Admin Login URL
\`\`\`
https://yourdomain.com/auth/super_admin/login
\`\`\`

### Super Admin Dashboard URL
\`\`\`
https://yourdomain.com/auth/super_admin
\`\`\`

### Required Environment Variables (Minimum)
\`\`\`bash
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...
SUPER_ADMIN_JWT_SECRET=...  # Generate with: openssl rand -base64 32
\`\`\`

### Optional Environment Variables (MFA)
\`\`\`bash
SUPER_ADMIN_MFA_ENABLED=true
MFA_SECRET=...  # Generate with: openssl rand -hex 32
\`\`\`

### Key SQL Commands

\`\`\`sql
-- Create super admin from existing auth user
INSERT INTO super_admins (user_id, full_name, email, role, status)
VALUES ('USER-UUID-HERE', 'Name', 'email@domain.com', 'super_admin', 'active');

-- List all super admins
SELECT sa.*, u.email as auth_email 
FROM super_admins sa 
JOIN auth.users u ON sa.user_id = u.id;

-- Activate suspended account
UPDATE super_admins SET status = 'active' WHERE email = 'admin@domain.com';

-- View recent audit logs
SELECT * FROM super_admin_audit_logs ORDER BY created_at DESC LIMIT 20;
\`\`\`

---

## Security Best Practices

1. **Use Strong Passwords**: Minimum 12 characters with uppercase, lowercase, numbers, and symbols
2. **Enable MFA**: Especially for production environments
3. **Rotate Secrets**: Change JWT and MFA secrets every 90 days
4. **Limit Super Admins**: Only create super admin accounts for trusted personnel
5. **Monitor Audit Logs**: Regularly review login attempts and actions
6. **Use IP Whitelisting**: Consider restricting super admin access to specific IP addresses
7. **Set Session Timeout**: Default is 8 hours, adjust based on security needs
8. **Regular Backups**: Backup super_admins and audit_logs tables regularly

---

## Need Help?

- Check `/docs/SUPER_ADMIN_AUTH_SYSTEM.md` for authentication flow details
- Check `/docs/TROUBLESHOOTING_SUBSCRIPTION_CONSTRAINT.md` for database issues
- Review Supabase logs in dashboard for detailed error messages
- Contact system administrator if issues persist
