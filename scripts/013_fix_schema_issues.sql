-- Migration: Fix schema issues across savings_plans, withdrawal_requests tables
-- and ensure Supabase schema cache is refreshed

-- 1. Ensure savings_plans has start_date (add if missing, safe to run repeatedly)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'savings_plans' AND column_name = 'start_date'
  ) THEN
    ALTER TABLE savings_plans ADD COLUMN start_date date DEFAULT CURRENT_DATE;
  END IF;
END $$;

-- 2. Ensure savings_plans has all required columns
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'savings_plans' AND column_name = 'withdrawal_date'
  ) THEN
    ALTER TABLE savings_plans ADD COLUMN withdrawal_date date;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'savings_plans' AND column_name = 'lock_until_target'
  ) THEN
    ALTER TABLE savings_plans ADD COLUMN lock_until_target boolean DEFAULT false;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'savings_plans' AND column_name = 'auto_debit_enabled'
  ) THEN
    ALTER TABLE savings_plans ADD COLUMN auto_debit_enabled boolean DEFAULT false;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'savings_plans' AND column_name = 'auto_debit_amount'
  ) THEN
    ALTER TABLE savings_plans ADD COLUMN auto_debit_amount numeric(15,2);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'savings_plans' AND column_name = 'auto_debit_frequency'
  ) THEN
    ALTER TABLE savings_plans ADD COLUMN auto_debit_frequency text;
  END IF;
END $$;

-- 3. Add savings_plan_id to withdrawal_requests if missing
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'withdrawal_requests' AND column_name = 'savings_plan_id'
  ) THEN
    ALTER TABLE withdrawal_requests ADD COLUMN savings_plan_id uuid REFERENCES savings_plans(id) ON DELETE SET NULL;
  END IF;
END $$;

-- 4. Add reason column to withdrawal_requests if missing
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'withdrawal_requests' AND column_name = 'reason'
  ) THEN
    ALTER TABLE withdrawal_requests ADD COLUMN reason text;
  END IF;
END $$;

-- 5. Ensure paystack_settings has is_active column (the correct name used in schema)
-- and is_enabled as alias for backward compat if apps use it
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'paystack_settings' AND column_name = 'is_active'
  ) THEN
    ALTER TABLE paystack_settings ADD COLUMN is_active boolean DEFAULT false;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'paystack_settings' AND column_name = 'is_enabled'
  ) THEN
    ALTER TABLE paystack_settings ADD COLUMN is_enabled boolean DEFAULT false;
  END IF;
END $$;

-- Sync is_active -> is_enabled so both work
UPDATE paystack_settings SET is_enabled = is_active WHERE is_enabled IS DISTINCT FROM is_active;

-- 6. Refresh Supabase schema cache by touching the tables
NOTIFY pgrst, 'reload schema';
