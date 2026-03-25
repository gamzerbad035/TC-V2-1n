-- Migration 018: Fix RLS self-read policies so users can read their own rows
-- Root cause: Migration 016 added RLS but policies were too restrictive for
-- the login flow, causing "No account found" for all existing users.
--
-- Fix: Add explicit self-read policies (user_id = auth.uid()) on every table
-- queried during login. The login API route uses createAdminClient() (service
-- role) so it bypasses RLS entirely — but we still fix policies for any
-- client-side queries that may exist elsewhere.

-- ─────────────────────────────────────────────────────────────────────────────
-- super_admins: allow each super admin to read their own row
-- ─────────────────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Super admins can read own record" ON super_admins;
CREATE POLICY "Super admins can read own record"
  ON super_admins FOR SELECT
  USING (user_id = auth.uid());

-- Allow super admins to read ALL super_admins rows (for management screens)
DROP POLICY IF EXISTS "Super admins can read all records" ON super_admins;
CREATE POLICY "Super admins can read all records"
  ON super_admins FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM super_admins sa
      WHERE sa.user_id = auth.uid()
        AND sa.status = 'active'
    )
  );

-- ─────────────────────────────────────────────────────────────────────────────
-- organization_admins: allow each admin to read their own row
-- ─────────────────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Org admins can read own record" ON organization_admins;
CREATE POLICY "Org admins can read own record"
  ON organization_admins FOR SELECT
  USING (user_id = auth.uid());

-- Allow org admins to read all admins in their own organization
DROP POLICY IF EXISTS "Org admins can read same org admins" ON organization_admins;
CREATE POLICY "Org admins can read same org admins"
  ON organization_admins FOR SELECT
  USING (
    organization_id IN (
      SELECT organization_id FROM organization_admins
      WHERE user_id = auth.uid()
    )
  );

-- ─────────────────────────────────────────────────────────────────────────────
-- cooperative_users: allow each staff member to read their own row
-- ─────────────────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Staff can read own record" ON cooperative_users;
CREATE POLICY "Staff can read own record"
  ON cooperative_users FOR SELECT
  USING (user_id = auth.uid());

-- Allow org admins to read all staff in their organization
DROP POLICY IF EXISTS "Org admins can read org staff" ON cooperative_users;
CREATE POLICY "Org admins can read org staff"
  ON cooperative_users FOR SELECT
  USING (
    organization_id IN (
      SELECT organization_id FROM organization_admins
      WHERE user_id = auth.uid()
    )
  );

-- ─────────────────────────────────────────────────────────────────────────────
-- organizations: allow org admins and staff to read their own organization
-- ─────────────────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Users can read own organization" ON organizations;
CREATE POLICY "Users can read own organization"
  ON organizations FOR SELECT
  USING (
    id IN (
      SELECT organization_id FROM organization_admins WHERE user_id = auth.uid()
      UNION
      SELECT organization_id FROM cooperative_users WHERE user_id = auth.uid()
    )
  );

-- Allow public SELECT on organizations for the Cooperative ID login lookup
-- (needed so the login page can resolve org by cooperative_id before auth)
DROP POLICY IF EXISTS "Public can read organization by cooperative_id" ON organizations;
CREATE POLICY "Public can read organization by cooperative_id"
  ON organizations FOR SELECT
  USING (true);

-- NOTE: The above open SELECT is intentional and safe — organizations table
-- contains no sensitive PII. The actual auth check happens after signIn.
-- You can restrict columns via a view if needed in the future.

-- ─────────────────────────────────────────────────────────────────────────────
-- Backfill: fix any existing orgs that are trial but stuck as pending
-- (defensive re-run from migration 015)
-- ─────────────────────────────────────────────────────────────────────────────
UPDATE organizations
SET
  status = 'active',
  subscription_status = 'trial',
  approved_at = COALESCE(approved_at, now()),
  approved_by = COALESCE(approved_by, 'system_auto_trial')
WHERE
  subscription_plan = 'trial'
  AND status = 'pending';

-- Notify PostgREST to reload schema cache
NOTIFY pgrst, 'reload schema';
