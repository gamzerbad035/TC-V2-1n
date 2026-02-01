-- Migration: Add Manual Account Fields to Organizations Table
-- Date: 2026-02-01
-- Purpose: Enable cooperatives to configure manual bank accounts for loan disbursements

-- Add manual account fields to organizations table
ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS manual_account_name VARCHAR(255),
ADD COLUMN IF NOT EXISTS manual_account_number VARCHAR(20),
ADD COLUMN IF NOT EXISTS manual_bank_name VARCHAR(100),
ADD COLUMN IF NOT EXISTS manual_bank_code VARCHAR(10);

-- Add comments for documentation
COMMENT ON COLUMN organizations.manual_account_name IS 'Cooperative''s bank account name for manual loan disbursements';
COMMENT ON COLUMN organizations.manual_account_number IS 'Cooperative''s bank account number';
COMMENT ON COLUMN organizations.manual_bank_name IS 'Name of the bank holding the account';
COMMENT ON COLUMN organizations.manual_bank_code IS 'CBN bank code (optional, for integrations)';

-- Create index for faster lookups
CREATE INDEX IF NOT EXISTS idx_organizations_manual_account 
ON organizations(manual_account_number) 
WHERE manual_account_number IS NOT NULL;

-- Verify the migration
SELECT 
    column_name, 
    data_type, 
    is_nullable 
FROM information_schema.columns 
WHERE table_name = 'organizations' 
AND column_name LIKE 'manual_%'
ORDER BY column_name;
