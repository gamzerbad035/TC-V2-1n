-- Add password reset columns to organization_admins table
-- This enables token-based password reset via Resend email

-- Add the password_reset_token column
ALTER TABLE organization_admins 
ADD COLUMN IF NOT EXISTS password_reset_token TEXT;

-- Add the password_reset_expires column
ALTER TABLE organization_admins 
ADD COLUMN IF NOT EXISTS password_reset_expires TIMESTAMP WITH TIME ZONE;

-- Add the password_hash column if it doesn't exist (for storing hashed passwords)
ALTER TABLE organization_admins 
ADD COLUMN IF NOT EXISTS password_hash TEXT;

-- Create an index on password_reset_token for faster lookups
CREATE INDEX IF NOT EXISTS idx_org_admins_reset_token 
ON organization_admins(password_reset_token) 
WHERE password_reset_token IS NOT NULL;

-- Add a comment to document the columns
COMMENT ON COLUMN organization_admins.password_reset_token IS 'Secure token for password reset flow via Resend email';
COMMENT ON COLUMN organization_admins.password_reset_expires IS 'Expiration timestamp for password reset token';
COMMENT ON COLUMN organization_admins.password_hash IS 'Bcrypt hashed password for backup authentication';
