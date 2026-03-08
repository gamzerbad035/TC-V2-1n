-- Migration: Add missing columns to super_admins table
-- Addresses error: 'Could not find the created_by column of super_admins in the schema cache'

-- Add created_by column (references the super admin user_id who created this account)
ALTER TABLE public.super_admins
  ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

-- Add permissions column for granular access control (JSONB to store permission flags)
ALTER TABLE public.super_admins
  ADD COLUMN IF NOT EXISTS permissions jsonb DEFAULT '{
    "manage_cooperatives": true,
    "manage_subscriptions": true,
    "view_reports": true,
    "manage_settings": true,
    "create_super_admins": false
  }'::jsonb;

-- Add updated_at column for tracking record modifications
ALTER TABLE public.super_admins
  ADD COLUMN IF NOT EXISTS updated_at timestamp with time zone DEFAULT now();

-- Backfill updated_at for existing rows that have no value
UPDATE public.super_admins
  SET updated_at = created_at
  WHERE updated_at IS NULL;

-- Create an index on created_by to support lookups of "who created this admin"
CREATE INDEX IF NOT EXISTS idx_super_admins_created_by
  ON public.super_admins (created_by);

-- Confirm the columns were added successfully
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name   = 'super_admins'
      AND column_name  = 'created_by'
  ) THEN
    RAISE NOTICE 'SUCCESS: created_by column exists on super_admins';
  ELSE
    RAISE EXCEPTION 'FAILED: created_by column was not added to super_admins';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name   = 'super_admins'
      AND column_name  = 'permissions'
  ) THEN
    RAISE NOTICE 'SUCCESS: permissions column exists on super_admins';
  ELSE
    RAISE EXCEPTION 'FAILED: permissions column was not added to super_admins';
  END IF;
END $$;
