-- Migration: Add Next of Kin Fields to Members Table
-- Description: Adds next_of_kin_name, next_of_kin_phone, and next_of_kin_relationship columns
-- Date: 2026-02-02
-- Purpose: Resolve schema cache error for next_of_kin_name during profile completion

-- Add next_of_kin_name column
ALTER TABLE members 
ADD COLUMN IF NOT EXISTS next_of_kin_name TEXT;

-- Add next_of_kin_phone column
ALTER TABLE members 
ADD COLUMN IF NOT EXISTS next_of_kin_phone TEXT;

-- Add next_of_kin_relationship column
ALTER TABLE members 
ADD COLUMN IF NOT EXISTS next_of_kin_relationship TEXT;

-- Add comments for documentation
COMMENT ON COLUMN members.next_of_kin_name IS 'Full name of the member''s next of kin for emergency contact purposes';
COMMENT ON COLUMN members.next_of_kin_phone IS 'Phone number of the member''s next of kin';
COMMENT ON COLUMN members.next_of_kin_relationship IS 'Relationship to the member (spouse, parent, sibling, child, friend, other)';

-- Create index for potential lookups
CREATE INDEX IF NOT EXISTS idx_members_next_of_kin_name ON members(next_of_kin_name) WHERE next_of_kin_name IS NOT NULL;
