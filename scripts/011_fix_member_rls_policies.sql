-- =====================================================
-- FIX: Member RLS Policies for Profile Updates and Savings
-- =====================================================
-- This script fixes the authorization issues where:
-- 1. Members get "Unauthorized" when creating savings enrollments
-- 2. Members get "Failed to update profile" when completing profiles
-- =====================================================

-- Enable RLS on members table
ALTER TABLE members ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if any (to avoid conflicts)
DROP POLICY IF EXISTS "Members can view their own profile" ON members;
DROP POLICY IF EXISTS "Members can update their own profile" ON members;
DROP POLICY IF EXISTS "Members can insert their own profile" ON members;
DROP POLICY IF EXISTS "Admins can view members" ON members;
DROP POLICY IF EXISTS "Admins can manage members" ON members;

-- =====================================================
-- MEMBER POLICIES
-- =====================================================

-- Policy: Members can view their own profile
CREATE POLICY "Members can view their own profile" ON members
  FOR SELECT
  USING (user_id = auth.uid());

-- Policy: Members can update their own profile
CREATE POLICY "Members can update their own profile" ON members
  FOR UPDATE
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Policy: Members can insert their own profile (for registration)
CREATE POLICY "Members can insert their own profile" ON members
  FOR INSERT
  WITH CHECK (user_id = auth.uid());

-- Policy: Organization admins can view all members in their organization
CREATE POLICY "Admins can view members" ON members
  FOR SELECT
  USING (
    organization_id IN (
      SELECT organization_id 
      FROM organization_admins 
      WHERE user_id = auth.uid()
    )
  );

-- Policy: Organization admins can manage members in their organization
CREATE POLICY "Admins can manage members" ON members
  FOR ALL
  USING (
    organization_id IN (
      SELECT organization_id 
      FROM organization_admins 
      WHERE user_id = auth.uid()
    )
  );

-- =====================================================
-- FIX: Member Wallet RLS Policies
-- =====================================================

-- Check if member_wallets table has RLS enabled
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_tables 
    WHERE tablename = 'member_wallets' 
    AND schemaname = 'public' 
    AND rowsecurity = true
  ) THEN
    ALTER TABLE member_wallets ENABLE ROW LEVEL SECURITY;
  END IF;
END $$;

-- Drop existing wallet policies
DROP POLICY IF EXISTS "Members can view their wallet" ON member_wallets;
DROP POLICY IF EXISTS "Members can update their wallet" ON member_wallets;
DROP POLICY IF EXISTS "Admins can view wallets" ON member_wallets;
DROP POLICY IF EXISTS "Admins can manage wallets" ON member_wallets;

-- Policy: Members can view their own wallet
CREATE POLICY "Members can view their wallet" ON member_wallets
  FOR SELECT
  USING (
    member_id IN (
      SELECT id FROM members WHERE user_id = auth.uid()
    )
    OR
    id IN (
      SELECT id FROM members WHERE user_id = auth.uid()
    )
  );

-- Policy: Members can update their own wallet (for deductions)
CREATE POLICY "Members can update their wallet" ON member_wallets
  FOR UPDATE
  USING (
    member_id IN (
      SELECT id FROM members WHERE user_id = auth.uid()
    )
    OR
    id IN (
      SELECT id FROM members WHERE user_id = auth.uid()
    )
  );

-- Policy: Admins can view wallets in their organization
CREATE POLICY "Admins can view wallets" ON member_wallets
  FOR SELECT
  USING (
    organization_id IN (
      SELECT organization_id 
      FROM organization_admins 
      WHERE user_id = auth.uid()
    )
  );

-- Policy: Admins can manage wallets in their organization
CREATE POLICY "Admins can manage wallets" ON member_wallets
  FOR ALL
  USING (
    organization_id IN (
      SELECT organization_id 
      FROM organization_admins 
      WHERE user_id = auth.uid()
    )
  );

-- =====================================================
-- FIX: Transactions RLS Policies
-- =====================================================

DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_tables 
    WHERE tablename = 'transactions' 
    AND schemaname = 'public' 
    AND rowsecurity = true
  ) THEN
    ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;
  END IF;
END $$;

DROP POLICY IF EXISTS "Members can view their transactions" ON transactions;
DROP POLICY IF EXISTS "Members can insert transactions" ON transactions;
DROP POLICY IF EXISTS "Admins can view transactions" ON transactions;
DROP POLICY IF EXISTS "Admins can manage transactions" ON transactions;

-- Policy: Members can view their own transactions
CREATE POLICY "Members can view their transactions" ON transactions
  FOR SELECT
  USING (
    member_id IN (
      SELECT id FROM members WHERE user_id = auth.uid()
    )
  );

-- Policy: Members can insert transactions (for wallet operations)
CREATE POLICY "Members can insert transactions" ON transactions
  FOR INSERT
  WITH CHECK (
    member_id IN (
      SELECT id FROM members WHERE user_id = auth.uid()
    )
  );

-- Policy: Admins can view transactions in their organization
CREATE POLICY "Admins can view transactions" ON transactions
  FOR SELECT
  USING (
    organization_id IN (
      SELECT organization_id 
      FROM organization_admins 
      WHERE user_id = auth.uid()
    )
  );

-- Policy: Admins can manage transactions in their organization
CREATE POLICY "Admins can manage transactions" ON transactions
  FOR ALL
  USING (
    organization_id IN (
      SELECT organization_id 
      FROM organization_admins 
      WHERE user_id = auth.uid()
    )
  );

-- =====================================================
-- VERIFY: Existing Savings RLS Policies
-- =====================================================

-- These should already exist from previous migration
-- Just verify they're correct

-- Verify member_program_enrollments policies
DO $$
BEGIN
  -- UPDATE policy for members
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE tablename = 'member_program_enrollments' 
    AND policyname = 'Members can update their enrollments'
  ) THEN
    CREATE POLICY "Members can update their enrollments" ON member_program_enrollments
      FOR UPDATE
      USING (
        member_id IN (
          SELECT id FROM members WHERE user_id = auth.uid()
        )
      )
      WITH CHECK (
        member_id IN (
          SELECT id FROM members WHERE user_id = auth.uid()
        )
      );
  END IF;
END $$;

-- Verify savings_contributions UPDATE policy
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE tablename = 'savings_contributions' 
    AND policyname = 'Members can update their contributions'
  ) THEN
    CREATE POLICY "Members can update their contributions" ON savings_contributions
      FOR UPDATE
      USING (
        member_id IN (
          SELECT id FROM members WHERE user_id = auth.uid()
        )
      );
  END IF;
END $$;

-- =====================================================
-- GRANT PERMISSIONS
-- =====================================================

-- Ensure authenticated users can access these tables
GRANT SELECT, INSERT, UPDATE ON members TO authenticated;
GRANT SELECT, INSERT, UPDATE ON member_wallets TO authenticated;
GRANT SELECT, INSERT, UPDATE ON transactions TO authenticated;
GRANT SELECT, INSERT, UPDATE ON member_program_enrollments TO authenticated;
GRANT SELECT, INSERT, UPDATE ON savings_contributions TO authenticated;
GRANT SELECT ON savings_programs TO authenticated;

-- =====================================================
-- VERIFICATION QUERIES
-- =====================================================

-- Run these to verify policies are in place:
-- SELECT tablename, policyname, cmd FROM pg_policies WHERE tablename = 'members';
-- SELECT tablename, rowsecurity FROM pg_tables WHERE tablename IN ('members', 'member_wallets', 'transactions');
