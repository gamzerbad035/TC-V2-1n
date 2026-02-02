-- Migration: Add missing columns to savings_plans table
-- Date: 2025-01-XX
-- Purpose: Resolve schema cache errors for savings plan creation

-- Add description column if it doesn't exist
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'savings_plans' 
        AND column_name = 'description'
    ) THEN
        ALTER TABLE savings_plans ADD COLUMN description TEXT;
        COMMENT ON COLUMN savings_plans.description IS 'Optional description or goal for the savings plan';
    END IF;
END $$;

-- Add auto_debit_enabled column if it doesn't exist
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'savings_plans' 
        AND column_name = 'auto_debit_enabled'
    ) THEN
        ALTER TABLE savings_plans ADD COLUMN auto_debit_enabled BOOLEAN DEFAULT false;
        COMMENT ON COLUMN savings_plans.auto_debit_enabled IS 'Whether automatic deductions are enabled';
    END IF;
END $$;

-- Add auto_debit_amount column if it doesn't exist
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'savings_plans' 
        AND column_name = 'auto_debit_amount'
    ) THEN
        ALTER TABLE savings_plans ADD COLUMN auto_debit_amount DECIMAL(15, 2);
        COMMENT ON COLUMN savings_plans.auto_debit_amount IS 'Amount to auto-deduct per frequency';
    END IF;
END $$;

-- Add auto_debit_frequency column if it doesn't exist
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'savings_plans' 
        AND column_name = 'auto_debit_frequency'
    ) THEN
        ALTER TABLE savings_plans ADD COLUMN auto_debit_frequency TEXT 
        CHECK (auto_debit_frequency IN ('daily', 'weekly', 'monthly', 'quarterly'));
        COMMENT ON COLUMN savings_plans.auto_debit_frequency IS 'Frequency of automatic deductions';
    END IF;
END $$;

-- Add lock_until_target column if it doesn't exist
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'savings_plans' 
        AND column_name = 'lock_until_target'
    ) THEN
        ALTER TABLE savings_plans ADD COLUMN lock_until_target BOOLEAN DEFAULT false;
        COMMENT ON COLUMN savings_plans.lock_until_target IS 'Whether withdrawals are locked until target is reached';
    END IF;
END $$;

-- Create index on member_id and status for faster queries
CREATE INDEX IF NOT EXISTS idx_savings_plans_member_status 
ON savings_plans(member_id, status);

-- Create index on organization_id for cooperative queries
CREATE INDEX IF NOT EXISTS idx_savings_plans_organization 
ON savings_plans(organization_id);
