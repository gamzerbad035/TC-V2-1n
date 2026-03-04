-- Add missing columns to organizations table
ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS allowed_loan_types text[] DEFAULT '{}';

-- Add missing columns to savings_plans table
ALTER TABLE savings_plans 
ADD COLUMN IF NOT EXISTS start_date date;

-- Add missing columns to loan_types table
ALTER TABLE loan_types 
ADD COLUMN IF NOT EXISTS interest_type text DEFAULT 'fixed';

-- Ensure required fields are set in members table for registration
-- The members table already has all necessary columns, but let's ensure status defaults properly
UPDATE members SET status = 'pending' WHERE status IS NULL OR status = '';

-- Ensure contributions table has all necessary fields
-- Check for any missing columns in cooperatives workflow
ALTER TABLE cooperative_savings_programs
ADD COLUMN IF NOT EXISTS registration_deadline date;

-- Ensure savings_plans has all required fields for creation
ALTER TABLE savings_plans
ADD COLUMN IF NOT EXISTS contribution_frequency text DEFAULT 'monthly';

-- Add columns for better member deposit tracking
ALTER TABLE member_wallets
ADD COLUMN IF NOT EXISTS last_deposit_date timestamp with time zone;

-- Add columns for transaction tracking in finance requests
ALTER TABLE savings_contribution_requests
ADD COLUMN IF NOT EXISTS payment_reference text;

-- Add columns to cooperative_users for better user management
ALTER TABLE cooperative_users
ADD COLUMN IF NOT EXISTS is_primary_admin boolean DEFAULT false;

-- Ensure loan_types have all required fields
ALTER TABLE loan_types
ADD COLUMN IF NOT EXISTS requires_collateral boolean DEFAULT false;

-- Index improvements for common queries
CREATE INDEX IF NOT EXISTS idx_organizations_allowed_loan_types ON organizations USING GIN(allowed_loan_types);
CREATE INDEX IF NOT EXISTS idx_loan_types_interest_type ON loan_types(interest_type);
CREATE INDEX IF NOT EXISTS idx_savings_plans_start_date ON savings_plans(start_date);
