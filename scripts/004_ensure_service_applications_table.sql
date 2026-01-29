-- =====================================================
-- Ensure service_applications table exists with correct schema
-- =====================================================

CREATE TABLE IF NOT EXISTS service_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id UUID NOT NULL REFERENCES cooperative_services(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  
  -- Application Details
  requested_amount NUMERIC(15, 2),
  purpose TEXT,
  additional_notes TEXT,
  admin_notes TEXT,
  
  -- Submitted Documents
  documents JSONB DEFAULT '[]'::jsonb,
  
  -- Status
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'under_review', 'approved', 'rejected', 'cancelled')),
  rejection_reason TEXT,
  
  -- Approval Information
  application_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ,
  reviewed_by UUID,
  approved_at TIMESTAMPTZ,
  approved_by UUID,
  
  -- Timestamps
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes if they don't exist
CREATE INDEX IF NOT EXISTS idx_service_applications_service_id ON service_applications(service_id);
CREATE INDEX IF NOT EXISTS idx_service_applications_member_id ON service_applications(member_id);
CREATE INDEX IF NOT EXISTS idx_service_applications_organization_id ON service_applications(organization_id);
CREATE INDEX IF NOT EXISTS idx_service_applications_status ON service_applications(status);
CREATE INDEX IF NOT EXISTS idx_service_applications_org_status ON service_applications(organization_id, status);

-- Add updated_at trigger
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_service_applications_updated_at ON service_applications;
CREATE TRIGGER update_service_applications_updated_at
  BEFORE UPDATE ON service_applications
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Add missing columns if they don't exist (for existing tables)
DO $$ 
BEGIN
  -- Check and add purpose column
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name = 'service_applications' AND column_name = 'purpose') THEN
    ALTER TABLE service_applications ADD COLUMN purpose TEXT;
  END IF;

  -- Check and add requested_amount column
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name = 'service_applications' AND column_name = 'requested_amount') THEN
    ALTER TABLE service_applications ADD COLUMN requested_amount NUMERIC(15, 2);
  END IF;

  -- Check and add additional_notes column
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name = 'service_applications' AND column_name = 'additional_notes') THEN
    ALTER TABLE service_applications ADD COLUMN additional_notes TEXT;
  END IF;

  -- Check and add documents column
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name = 'service_applications' AND column_name = 'documents') THEN
    ALTER TABLE service_applications ADD COLUMN documents JSONB DEFAULT '[]'::jsonb;
  END IF;

  -- Check and add application_date column
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name = 'service_applications' AND column_name = 'application_date') THEN
    ALTER TABLE service_applications ADD COLUMN application_date TIMESTAMPTZ DEFAULT NOW();
  END IF;
END $$;
