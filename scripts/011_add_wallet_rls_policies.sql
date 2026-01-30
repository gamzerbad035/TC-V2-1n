-- =====================================================
-- ADD RLS POLICIES FOR MEMBER_WALLETS AND WALLET_TRANSACTIONS
-- =====================================================

-- Enable RLS on member_wallets table if not already enabled
ALTER TABLE member_wallets ENABLE ROW LEVEL SECURITY;

-- Enable RLS on transactions table if not already enabled
ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;

-- =====================================================
-- MEMBER_WALLETS TABLE POLICIES
-- =====================================================

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Members can view their own wallet" ON member_wallets;
DROP POLICY IF EXISTS "Organizations can view member wallets" ON member_wallets;
DROP POLICY IF EXISTS "System can manage wallets" ON member_wallets;

-- Policy: Members can view their own wallet
CREATE POLICY "Members can view their own wallet"
ON member_wallets
FOR SELECT
TO public
USING (
  member_id IN (
    SELECT id FROM members WHERE user_id = auth.uid()
  )
);

-- Policy: Organizations (admins) can view all member wallets in their organization
CREATE POLICY "Organizations can view member wallets"
ON member_wallets
FOR SELECT
TO public
USING (
  organization_id IN (
    SELECT organization_id FROM organization_admins WHERE user_id = auth.uid()
  )
);

-- Policy: System can manage all wallets (for service role key operations)
-- This allows INSERT, UPDATE, DELETE operations when using service role key
CREATE POLICY "System can manage wallets"
ON member_wallets
FOR ALL
TO public
USING (true)
WITH CHECK (true);

-- =====================================================
-- TRANSACTIONS TABLE POLICIES
-- =====================================================

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Members can view their transactions" ON transactions;
DROP POLICY IF EXISTS "Organizations can view member transactions" ON transactions;
DROP POLICY IF EXISTS "System can manage transactions" ON transactions;

-- Policy: Members can view their own transactions
CREATE POLICY "Members can view their transactions"
ON transactions
FOR SELECT
TO public
USING (
  member_id IN (
    SELECT id FROM members WHERE user_id = auth.uid()
  )
);

-- Policy: Organizations (admins) can view all transactions in their organization
CREATE POLICY "Organizations can view member transactions"
ON transactions
FOR SELECT
TO public
USING (
  organization_id IN (
    SELECT organization_id FROM organization_admins WHERE user_id = auth.uid()
  )
);

-- Policy: System can manage all transactions (for service role operations)
CREATE POLICY "System can manage transactions"
ON transactions
FOR ALL
TO public
USING (true)
WITH CHECK (true);

-- =====================================================
-- VERIFICATION
-- =====================================================

-- Display the created policies
SELECT 
  tablename, 
  policyname, 
  cmd as command,
  roles,
  CASE 
    WHEN cmd = 'SELECT' THEN 'Read Access'
    WHEN cmd = 'ALL' THEN 'Full Access'
    ELSE cmd
  END as access_type
FROM pg_policies 
WHERE tablename IN ('member_wallets', 'transactions')
ORDER BY tablename, policyname;
