-- Migration script to add virtual account numbers to existing members who don't have one
-- Run this script to ensure all members have virtual account numbers

-- First, let's see how many members need account numbers
SELECT 
  COUNT(*) as total_members,
  COUNT(virtual_account_number) as with_account,
  COUNT(*) - COUNT(virtual_account_number) as needs_account
FROM members;

-- Update members without virtual account numbers
-- This generates a 10-digit numeric account number based on organization ID and timestamp
UPDATE members
SET 
  virtual_account_number = LPAD(
    CONCAT(
      -- First 4 digits from organization_id hash
      SUBSTRING(
        CAST(
          ABS(
            ('x' || SUBSTRING(REPLACE(organization_id::text, '-', ''), 1, 8))::bit(32)::int
          ) AS text
        ), 1, 4
      ),
      -- Last 6 digits from created_at timestamp
      SUBSTRING(
        CAST(EXTRACT(EPOCH FROM created_at) * 1000 AS BIGINT)::text, 
        LENGTH(CAST(EXTRACT(EPOCH FROM created_at) * 1000 AS BIGINT)::text) - 5, 
        6
      )
    ), 10, '0'
  ),
  virtual_account_bank = 'TrustCoop Bank',
  virtual_account_name = full_name
WHERE virtual_account_number IS NULL;

-- Verify the update
SELECT 
  id, 
  full_name, 
  virtual_account_number, 
  virtual_account_bank,
  status
FROM members
ORDER BY created_at DESC
LIMIT 10;

-- Show summary after migration
SELECT 
  'Migration complete' as status,
  COUNT(*) as total_members,
  COUNT(virtual_account_number) as with_account
FROM members;
