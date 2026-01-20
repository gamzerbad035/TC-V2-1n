-- ====================================================================
-- SUPER ADMIN SETUP SCRIPT
-- ====================================================================
-- Run this script in Supabase SQL Editor to set up super admin tables
-- ====================================================================

-- Step 1: Create super_admins table
-- ====================================================================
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
        "system_settings": true,
        "approve_registrations": true,
        "manage_payments": true,
        "delete_data": false
    }'::jsonb,
    mfa_enabled BOOLEAN DEFAULT false,
    mfa_secret TEXT,
    backup_codes TEXT[],
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    last_login TIMESTAMPTZ,
    login_count INTEGER DEFAULT 0,
    CONSTRAINT super_admins_email_format CHECK (email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$')
);

-- Step 2: Create indexes
-- ====================================================================
CREATE INDEX IF NOT EXISTS idx_super_admins_user_id ON super_admins(user_id);
CREATE INDEX IF NOT EXISTS idx_super_admins_email ON super_admins(email);
CREATE INDEX IF NOT EXISTS idx_super_admins_status ON super_admins(status);
CREATE INDEX IF NOT EXISTS idx_super_admins_role ON super_admins(role);

-- Step 3: Create audit log table
-- ====================================================================
CREATE TABLE IF NOT EXISTS super_admin_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    super_admin_id UUID REFERENCES super_admins(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    resource_type TEXT,
    resource_id TEXT,
    details JSONB,
    ip_address TEXT,
    user_agent TEXT,
    status TEXT DEFAULT 'success' CHECK (status IN ('success', 'failure', 'warning')),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_super_admin_audit_logs_admin ON super_admin_audit_logs(super_admin_id);
CREATE INDEX IF NOT EXISTS idx_super_admin_audit_logs_created ON super_admin_audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_super_admin_audit_logs_action ON super_admin_audit_logs(action);

-- Step 4: Create helper functions
-- ====================================================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_super_admin_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for updated_at
DROP TRIGGER IF EXISTS update_super_admins_updated_at ON super_admins;
CREATE TRIGGER update_super_admins_updated_at
    BEFORE UPDATE ON super_admins
    FOR EACH ROW
    EXECUTE FUNCTION update_super_admin_updated_at();

-- Function to log super admin actions
CREATE OR REPLACE FUNCTION log_super_admin_action(
    p_super_admin_id UUID,
    p_action TEXT,
    p_resource_type TEXT DEFAULT NULL,
    p_resource_id TEXT DEFAULT NULL,
    p_details JSONB DEFAULT NULL,
    p_status TEXT DEFAULT 'success'
)
RETURNS UUID AS $$
DECLARE
    v_log_id UUID;
BEGIN
    INSERT INTO super_admin_audit_logs (
        super_admin_id,
        action,
        resource_type,
        resource_id,
        details,
        status
    ) VALUES (
        p_super_admin_id,
        p_action,
        p_resource_type,
        p_resource_id,
        p_details,
        p_status
    )
    RETURNING id INTO v_log_id;
    
    RETURN v_log_id;
END;
$$ LANGUAGE plpgsql;

-- Function to create super admin from existing auth user
CREATE OR REPLACE FUNCTION create_super_admin_from_auth_user(
    p_email TEXT,
    p_full_name TEXT,
    p_phone TEXT DEFAULT NULL,
    p_role TEXT DEFAULT 'super_admin'
)
RETURNS TABLE(
    success BOOLEAN,
    super_admin_id UUID,
    user_id UUID,
    message TEXT
) AS $$
DECLARE
    v_user_id UUID;
    v_super_admin_id UUID;
BEGIN
    -- Check if user exists in auth.users
    SELECT id INTO v_user_id 
    FROM auth.users 
    WHERE email = p_email;
    
    IF v_user_id IS NULL THEN
        RETURN QUERY SELECT 
            false,
            NULL::UUID,
            NULL::UUID,
            'Error: User not found in auth.users. Create user first via Supabase Dashboard.'::TEXT;
        RETURN;
    END IF;
    
    -- Check if already a super admin
    IF EXISTS (SELECT 1 FROM super_admins WHERE user_id = v_user_id) THEN
        SELECT id INTO v_super_admin_id FROM super_admins WHERE user_id = v_user_id;
        RETURN QUERY SELECT 
            false,
            v_super_admin_id,
            v_user_id,
            'Error: User is already a super admin.'::TEXT;
        RETURN;
    END IF;
    
    -- Create super admin
    INSERT INTO super_admins (
        user_id,
        full_name,
        email,
        phone,
        role,
        status
    ) VALUES (
        v_user_id,
        p_full_name,
        p_email,
        p_phone,
        p_role,
        'active'
    )
    RETURNING id INTO v_super_admin_id;
    
    RETURN QUERY SELECT 
        true,
        v_super_admin_id,
        v_user_id,
        'Success: Super admin created successfully.'::TEXT;
END;
$$ LANGUAGE plpgsql;

-- Function to get super admin by email
CREATE OR REPLACE FUNCTION get_super_admin_by_email(p_email TEXT)
RETURNS TABLE(
    id UUID,
    user_id UUID,
    full_name TEXT,
    email TEXT,
    phone TEXT,
    role TEXT,
    status TEXT,
    permissions JSONB,
    mfa_enabled BOOLEAN,
    last_login TIMESTAMPTZ,
    login_count INTEGER,
    created_at TIMESTAMPTZ
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        sa.id,
        sa.user_id,
        sa.full_name,
        sa.email,
        sa.phone,
        sa.role,
        sa.status,
        sa.permissions,
        sa.mfa_enabled,
        sa.last_login,
        sa.login_count,
        sa.created_at
    FROM super_admins sa
    WHERE sa.email = p_email;
END;
$$ LANGUAGE plpgsql;

-- Step 5: Verify tables and functions
-- ====================================================================
DO $$
BEGIN
    -- Check if tables exist
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'super_admins') THEN
        RAISE NOTICE 'SUCCESS: super_admins table created';
    ELSE
        RAISE EXCEPTION 'ERROR: super_admins table not created';
    END IF;
    
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'super_admin_audit_logs') THEN
        RAISE NOTICE 'SUCCESS: super_admin_audit_logs table created';
    ELSE
        RAISE EXCEPTION 'ERROR: super_admin_audit_logs table not created';
    END IF;
    
    -- Check if functions exist
    IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'create_super_admin_from_auth_user') THEN
        RAISE NOTICE 'SUCCESS: Helper functions created';
    END IF;
END $$;

-- Display summary
SELECT 
    'Setup Complete!' as status,
    (SELECT COUNT(*) FROM super_admins) as total_super_admins,
    (SELECT COUNT(*) FROM super_admin_audit_logs) as total_audit_logs;

-- ====================================================================
-- NEXT STEPS
-- ====================================================================
-- 1. Create a user in Supabase Dashboard (Authentication > Users)
-- 2. Copy the User ID
-- 3. Run one of the commands below to create a super admin:

-- OPTION 1: Using helper function (Recommended)
-- SELECT * FROM create_super_admin_from_auth_user(
--     'admin@yourdomain.com',
--     'System Administrator',
--     '+234800000000'
-- );

-- OPTION 2: Direct INSERT
-- INSERT INTO super_admins (user_id, full_name, email, phone, role, status)
-- VALUES (
--     'YOUR-USER-ID-HERE'::uuid,
--     'System Administrator',
--     'admin@yourdomain.com',
--     '+234800000000',
--     'super_admin',
--     'active'
-- );

-- 4. Verify the super admin was created:
-- SELECT * FROM super_admins;

-- 5. Set up environment variables:
--    - SUPER_ADMIN_JWT_SECRET=<generate with: openssl rand -base64 32>
--    - SUPER_ADMIN_MFA_ENABLED=false (or true if you want MFA)
--    - MFA_SECRET=<generate with: openssl rand -hex 32> (only if MFA enabled)

-- 6. Test login at: https://yourdomain.com/auth/super_admin/login
