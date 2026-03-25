-- Migration: Migrate coopeasy_admins to super_admins and clean up legacy references
-- This migration consolidates the legacy coopeasy_admins table into the super_admins table
-- and removes the deprecated coopeasy infrastructure

-- Step 1: Migrate any data from coopeasy_admins to super_admins (if not already present)
INSERT INTO super_admins (
  user_id,
  full_name,
  email,
  phone,
  role,
  status,
  created_at,
  updated_at
)
SELECT 
  ca.user_id,
  ca.full_name,
  ca.email,
  ca.phone,
  CASE 
    WHEN ca.role = 'manager' THEN 'super_admin'
    WHEN ca.role = 'staff' THEN 'support'
    ELSE 'support'
  END as role,
  ca.status,
  ca.created_at,
  COALESCE(ca.updated_at, NOW())
FROM coopeasy_admins ca
WHERE ca.user_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM super_admins sa WHERE sa.user_id = ca.user_id
  )
  AND NOT EXISTS (
    SELECT 1 FROM super_admins sa WHERE sa.email = ca.email
  );

-- Step 2: Update the RLS policy on coopeasy_admins to allow super_admins to manage it
-- (This ensures backward compatibility during the transition period)
DROP POLICY IF EXISTS "Super admins can manage coopeasy admins" ON coopeasy_admins;

-- Step 3: Rename the table to indicate it's deprecated (archive it)
-- We don't drop it immediately to allow for rollback if needed
ALTER TABLE IF EXISTS coopeasy_admins RENAME TO coopeasy_admins_archived;

-- Step 4: Create a view for backward compatibility (in case any code still references the old table)
CREATE OR REPLACE VIEW coopeasy_admins AS
SELECT 
  id,
  user_id,
  full_name,
  email,
  phone,
  CASE 
    WHEN role = 'super_admin' THEN 'manager'
    ELSE 'staff'
  END as role,
  status,
  created_at,
  updated_at
FROM super_admins;

-- Step 5: Grant appropriate permissions on the view
GRANT SELECT ON coopeasy_admins TO authenticated;
GRANT SELECT ON coopeasy_admins TO anon;

-- Notify PostgREST to reload schema
NOTIFY pgrst, 'reload schema';
