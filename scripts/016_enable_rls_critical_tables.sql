-- Enable RLS on critical tables that currently lack it
-- This migration adds Row Level Security policies to protect sensitive data

-- ============================================================================
-- ORGANIZATIONS TABLE - Critical cooperative data
-- ============================================================================
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;

-- Super admins can manage all organizations
CREATE POLICY "Super admins can manage organizations" ON organizations
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM super_admins 
      WHERE super_admins.user_id = auth.uid() 
      AND super_admins.status = 'active'
    )
  );

-- Organization admins can view their own organization
CREATE POLICY "Admins can view their organization" ON organizations
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_admins 
      WHERE organization_admins.organization_id = organizations.id 
      AND organization_admins.user_id = auth.uid()
    )
  );

-- Organization admins can update their own organization (limited fields)
CREATE POLICY "Admins can update their organization" ON organizations
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM organization_admins 
      WHERE organization_admins.organization_id = organizations.id 
      AND organization_admins.user_id = auth.uid()
      AND organization_admins.is_primary = true
    )
  );

-- ============================================================================
-- ORGANIZATION_ADMINS TABLE
-- ============================================================================
ALTER TABLE organization_admins ENABLE ROW LEVEL SECURITY;

-- Super admins can manage all organization admins
CREATE POLICY "Super admins can manage org admins" ON organization_admins
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM super_admins 
      WHERE super_admins.user_id = auth.uid() 
      AND super_admins.status = 'active'
    )
  );

-- Primary admins can manage admins in their organization
CREATE POLICY "Primary admins can manage org admins" ON organization_admins
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM organization_admins AS oa
      WHERE oa.organization_id = organization_admins.organization_id 
      AND oa.user_id = auth.uid()
      AND oa.is_primary = true
    )
  );

-- Admins can view other admins in their organization
CREATE POLICY "Admins can view org admins" ON organization_admins
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_admins AS oa
      WHERE oa.organization_id = organization_admins.organization_id 
      AND oa.user_id = auth.uid()
    )
  );

-- ============================================================================
-- COOPERATIVE_USERS TABLE (Staff)
-- ============================================================================
ALTER TABLE cooperative_users ENABLE ROW LEVEL SECURITY;

-- Super admins can manage all cooperative users
CREATE POLICY "Super admins can manage coop users" ON cooperative_users
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM super_admins 
      WHERE super_admins.user_id = auth.uid() 
      AND super_admins.status = 'active'
    )
  );

-- Org admins can manage staff in their organization
CREATE POLICY "Org admins can manage staff" ON cooperative_users
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM organization_admins 
      WHERE organization_admins.organization_id = cooperative_users.organization_id 
      AND organization_admins.user_id = auth.uid()
    )
  );

-- Staff can view their own record
CREATE POLICY "Staff can view own record" ON cooperative_users
  FOR SELECT
  USING (user_id = auth.uid());

-- ============================================================================
-- SUPER_ADMINS TABLE
-- ============================================================================
ALTER TABLE super_admins ENABLE ROW LEVEL SECURITY;

-- Super admins can view all super admins
CREATE POLICY "Super admins can view all super admins" ON super_admins
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM super_admins AS sa
      WHERE sa.user_id = auth.uid() 
      AND sa.status = 'active'
    )
  );

-- Only super admins with specific permissions can manage other super admins
CREATE POLICY "Super admins can manage super admins" ON super_admins
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM super_admins AS sa
      WHERE sa.user_id = auth.uid() 
      AND sa.status = 'active'
      AND (sa.permissions->>'manage_admins')::boolean = true
    )
  );

-- ============================================================================
-- COOPEASY_ADMINS TABLE (Platform admins)
-- ============================================================================
ALTER TABLE coopeasy_admins ENABLE ROW LEVEL SECURITY;

-- Only super admins can manage platform admins
CREATE POLICY "Super admins can manage coopeasy admins" ON coopeasy_admins
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM super_admins 
      WHERE super_admins.user_id = auth.uid() 
      AND super_admins.status = 'active'
    )
  );

-- ============================================================================
-- LOANS TABLE
-- ============================================================================
ALTER TABLE loans ENABLE ROW LEVEL SECURITY;

-- Members can view their own loans
CREATE POLICY "Members can view their loans" ON loans
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM members 
      WHERE members.id = loans.member_id 
      AND members.user_id = auth.uid()
    )
  );

-- Org staff can manage loans in their organization
CREATE POLICY "Org staff can manage loans" ON loans
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM organization_admins 
      WHERE organization_admins.organization_id = loans.organization_id 
      AND organization_admins.user_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM cooperative_users 
      WHERE cooperative_users.organization_id = loans.organization_id 
      AND cooperative_users.user_id = auth.uid()
    )
  );

-- ============================================================================
-- CONTRIBUTIONS TABLE
-- ============================================================================
ALTER TABLE contributions ENABLE ROW LEVEL SECURITY;

-- Members can view their own contributions
CREATE POLICY "Members can view their contributions" ON contributions
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM members 
      WHERE members.id = contributions.member_id 
      AND members.user_id = auth.uid()
    )
  );

-- Org admins/staff can manage contributions
CREATE POLICY "Org staff can manage contributions" ON contributions
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM organization_admins 
      WHERE organization_admins.organization_id = contributions.organization_id 
      AND organization_admins.user_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM cooperative_users 
      WHERE cooperative_users.organization_id = contributions.organization_id 
      AND cooperative_users.user_id = auth.uid()
    )
  );

-- ============================================================================
-- REPAYMENTS TABLE
-- ============================================================================
ALTER TABLE repayments ENABLE ROW LEVEL SECURITY;

-- Members can view repayments for their loans
CREATE POLICY "Members can view their repayments" ON repayments
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM loans 
      JOIN members ON members.id = loans.member_id
      WHERE loans.id = repayments.loan_id 
      AND members.user_id = auth.uid()
    )
  );

-- Org staff can manage repayments
CREATE POLICY "Org staff can manage repayments" ON repayments
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM organization_admins 
      WHERE organization_admins.organization_id = repayments.organization_id 
      AND organization_admins.user_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM cooperative_users 
      WHERE cooperative_users.organization_id = repayments.organization_id 
      AND cooperative_users.user_id = auth.uid()
    )
  );

-- ============================================================================
-- NOTIFICATIONS TABLE
-- ============================================================================
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

-- Users can view their own notifications
CREATE POLICY "Users can view their notifications" ON notifications
  FOR SELECT
  USING (user_id = auth.uid() OR member_id IN (
    SELECT id FROM members WHERE user_id = auth.uid()
  ));

-- System can insert notifications
CREATE POLICY "System can insert notifications" ON notifications
  FOR INSERT
  WITH CHECK (true);

-- ============================================================================
-- LOAN_TYPES TABLE
-- ============================================================================
ALTER TABLE loan_types ENABLE ROW LEVEL SECURITY;

-- Members can view active loan types in their organization
CREATE POLICY "Members can view loan types" ON loan_types
  FOR SELECT
  USING (
    status = 'active' AND EXISTS (
      SELECT 1 FROM members 
      WHERE members.organization_id = loan_types.organization_id 
      AND members.user_id = auth.uid()
    )
  );

-- Org admins can manage loan types
CREATE POLICY "Org admins can manage loan types" ON loan_types
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM organization_admins 
      WHERE organization_admins.organization_id = loan_types.organization_id 
      AND organization_admins.user_id = auth.uid()
    )
  );

-- ============================================================================
-- COOPERATIVE_WALLETS TABLE
-- ============================================================================
ALTER TABLE cooperative_wallets ENABLE ROW LEVEL SECURITY;

-- Org admins can manage their cooperative wallet
CREATE POLICY "Org admins can manage cooperative wallet" ON cooperative_wallets
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM organization_admins 
      WHERE organization_admins.organization_id = cooperative_wallets.organization_id 
      AND organization_admins.user_id = auth.uid()
    )
  );

-- Super admins can view all cooperative wallets
CREATE POLICY "Super admins can view cooperative wallets" ON cooperative_wallets
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM super_admins 
      WHERE super_admins.user_id = auth.uid() 
      AND super_admins.status = 'active'
    )
  );

-- ============================================================================
-- PAYSTACK_SETTINGS TABLE (Sensitive payment credentials)
-- ============================================================================
ALTER TABLE paystack_settings ENABLE ROW LEVEL SECURITY;

-- Only org admins can manage their paystack settings
CREATE POLICY "Org admins can manage paystack settings" ON paystack_settings
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM organization_admins 
      WHERE organization_admins.organization_id = paystack_settings.organization_id 
      AND organization_admins.user_id = auth.uid()
      AND organization_admins.is_primary = true
    )
  );

-- ============================================================================
-- SYSTEM_SETTINGS TABLE
-- ============================================================================
ALTER TABLE system_settings ENABLE ROW LEVEL SECURITY;

-- Only super admins can manage system settings
CREATE POLICY "Super admins can manage system settings" ON system_settings
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM super_admins 
      WHERE super_admins.user_id = auth.uid() 
      AND super_admins.status = 'active'
    )
  );

-- Grant message for audit trail
COMMENT ON TABLE organizations IS 'RLS enabled: 2026-03-25 - Protects cooperative data with org-level isolation';
COMMENT ON TABLE organization_admins IS 'RLS enabled: 2026-03-25 - Protects admin accounts';
COMMENT ON TABLE cooperative_users IS 'RLS enabled: 2026-03-25 - Protects staff accounts';
COMMENT ON TABLE loans IS 'RLS enabled: 2026-03-25 - Protects sensitive loan data';
COMMENT ON TABLE contributions IS 'RLS enabled: 2026-03-25 - Protects member contribution records';
COMMENT ON TABLE paystack_settings IS 'RLS enabled: 2026-03-25 - Protects payment credentials';
