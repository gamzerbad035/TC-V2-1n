-- Migration: Add all missing columns for organization settings
-- This script ensures all columns used in the settings form exist in the database

-- Profile columns
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS organization_type text;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS year_established integer;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS primary_sector text;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS registration_type text;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS issuing_authority text;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS date_of_registration date;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS official_phone text;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS official_email text;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS office_street text;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS office_city text;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS office_lga text;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS office_state text;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS office_country text DEFAULT 'Nigeria';

-- Contact columns
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS primary_contact_person text;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS secondary_contact_person text;

-- Policy columns
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS min_savings_requirement numeric;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS loan_eligibility_criteria text;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS default_repayment_terms text;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS late_payment_penalty_rate numeric;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS approval_workflow text DEFAULT 'single-stage';

-- Workflow columns
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS member_onboarding_rules text;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS contribution_validation_rules text;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS loan_disbursement_logic text;

-- Ensure allowed_loan_types column exists and has correct type
-- This is already ARRAY type, just ensure it exists
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'organizations' AND column_name = 'allowed_loan_types'
    ) THEN
        ALTER TABLE organizations ADD COLUMN allowed_loan_types text[] DEFAULT '{}';
    END IF;
END $$;

-- Add index for allowed_loan_types if not exists
CREATE INDEX IF NOT EXISTS idx_organizations_allowed_loan_types ON organizations USING GIN(allowed_loan_types);

-- Verify the column exists and show its type
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'organizations' 
AND column_name IN ('allowed_loan_types', 'organization_type', 'year_established', 'primary_sector');
