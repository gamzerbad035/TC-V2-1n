-- Add temporary_password column to members table
-- This enables temporary password-based reset via Resend email

ALTER TABLE members 
ADD COLUMN IF NOT EXISTS temporary_password TEXT;

COMMENT ON COLUMN members.temporary_password IS 'Temporary password for member password reset flow';
