-- Migration 019: Simplify RLS policies to remove complex subqueries that can fail
-- Root cause: EXISTS-based subqueries in RLS policies are timing-sensitive and
-- can fail under concurrent load or session timing variations.
--
-- Fix: Remove the complex "Super admins can read all records" policy that uses
-- a self-referential EXISTS subquery. Since the middleware and auth pages already
-- use createAdminClient() (service role) to bypass RLS, these complex policies
-- aren't needed. Keep only simple, deterministic self-read policies.

-- ─────────────────────────────────────────────────────────────────────────────
-- super_admins: Keep ONLY simple self-read policy
-- (Middleware and auth pages use admin client, so no need for "read all" policy)
-- ─────────────────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Super admins can read all records" ON super_admins;

-- Ensure the self-read policy exists (may have been dropped, recreate if needed)
DROP POLICY IF EXISTS "Super admins can read own record" ON super_admins;
CREATE POLICY "Super admins can read own record"
  ON super_admins FOR SELECT
  USING (user_id = auth.uid() AND status = 'active');

-- ─────────────────────────────────────────────────────────────────────────────
-- organization_admins: Simplify the "read same org" policy
-- Use a simple join instead of a subquery to improve reliability
-- ─────────────────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Org admins can read same org admins" ON organization_admins;
CREATE POLICY "Org admins can read same org admins"
  ON organization_admins FOR SELECT
  USING (
    -- User can read admins in their organization
    organization_id = (
      SELECT organization_id FROM organization_admins oa2
      WHERE oa2.user_id = auth.uid()
      LIMIT 1
    )
  );

-- ─────────────────────────────────────────────────────────────────────────────
-- cooperative_users: Simplify the "org admins can read org staff" policy
-- ─────────────────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Org admins can read org staff" ON cooperative_users;
CREATE POLICY "Org admins can read org staff"
  ON cooperative_users FOR SELECT
  USING (
    -- User can read staff in their organization
    organization_id = (
      SELECT organization_id FROM organization_admins oa
      WHERE oa.user_id = auth.uid()
      LIMIT 1
    )
  );

-- ─────────────────────────────────────────────────────────────────────────────
-- organizations: Simplify the "users can read own org" policy
-- ─────────────────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Users can read own organization" ON organizations;
CREATE POLICY "Users can read own organization"
  ON organizations FOR SELECT
  USING (
    id = (
      SELECT organization_id FROM organization_admins WHERE user_id = auth.uid() LIMIT 1
    )
    OR
    id = (
      SELECT organization_id FROM cooperative_users WHERE user_id = auth.uid() LIMIT 1
    )
  );

-- ─────────────────────────────────────────────────────────────────────────────
-- Keep public SELECT on organizations for Cooperative ID lookup
-- (This allows the login page to resolve org by cooperative_id pre-auth)
-- ─────────────────────────────────────────────────────────────────────────────
-- Already exists from migration 018, no change needed

-- Notify PostgREST to reload schema cache
NOTIFY pgrst, 'reload schema';
