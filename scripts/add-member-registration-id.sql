-- Add member_registration_id column for public member signup links
-- This is a separate ID from cooperative_id which is used for admin login

-- Add the column with a unique constraint
ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS member_registration_id VARCHAR(20) UNIQUE;

-- Generate member_registration_id for existing organizations
-- Format: REG + cooperative_id suffix (e.g., REGCOOP001 -> REG001)
UPDATE organizations 
SET member_registration_id = 'REG' || LPAD(FLOOR(RANDOM() * 999999)::TEXT, 6, '0')
WHERE member_registration_id IS NULL;

-- Create a function to auto-generate member_registration_id for new organizations
CREATE OR REPLACE FUNCTION generate_member_registration_id()
RETURNS TRIGGER AS $$
DECLARE
  new_reg_id VARCHAR(20);
  attempts INT := 0;
BEGIN
  IF NEW.member_registration_id IS NULL THEN
    LOOP
      new_reg_id := 'REG' || LPAD(FLOOR(RANDOM() * 999999)::TEXT, 6, '0');
      -- Check if this ID already exists
      IF NOT EXISTS (SELECT 1 FROM organizations WHERE member_registration_id = new_reg_id) THEN
        NEW.member_registration_id := new_reg_id;
        EXIT;
      END IF;
      attempts := attempts + 1;
      IF attempts > 100 THEN
        RAISE EXCEPTION 'Could not generate unique member_registration_id';
      END IF;
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger to auto-generate member_registration_id
DROP TRIGGER IF EXISTS set_member_registration_id ON organizations;
CREATE TRIGGER set_member_registration_id
  BEFORE INSERT ON organizations
  FOR EACH ROW
  EXECUTE FUNCTION generate_member_registration_id();

-- Create index for faster lookups
CREATE INDEX IF NOT EXISTS idx_organizations_member_registration_id 
ON organizations(member_registration_id);

-- Add comment to explain the column
COMMENT ON COLUMN organizations.member_registration_id IS 'Public ID used for member registration links. Separate from cooperative_id which is used for admin login.';
