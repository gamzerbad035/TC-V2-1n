-- Create savings_contribution_requests table for approval workflow
CREATE TABLE IF NOT EXISTS savings_contribution_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  enrollment_id UUID NOT NULL REFERENCES member_program_enrollments(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  request_type TEXT NOT NULL CHECK (request_type IN ('contribution', 'withdrawal')),
  amount NUMERIC(15,2) NOT NULL CHECK (amount > 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reason TEXT,
  notes TEXT,
  reviewed_by UUID REFERENCES auth.users(id),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_contribution_requests_member ON savings_contribution_requests(member_id);
CREATE INDEX IF NOT EXISTS idx_contribution_requests_org ON savings_contribution_requests(organization_id);
CREATE INDEX IF NOT EXISTS idx_contribution_requests_status ON savings_contribution_requests(status);
CREATE INDEX IF NOT EXISTS idx_contribution_requests_enrollment ON savings_contribution_requests(enrollment_id);

-- Enable RLS
ALTER TABLE savings_contribution_requests ENABLE ROW LEVEL SECURITY;

-- RLS Policies
-- Members can view and create their own requests
CREATE POLICY "Members can view own requests" ON savings_contribution_requests
  FOR SELECT USING (
    member_id IN (SELECT id FROM members WHERE user_id = auth.uid())
  );

CREATE POLICY "Members can create own requests" ON savings_contribution_requests
  FOR INSERT WITH CHECK (
    member_id IN (SELECT id FROM members WHERE user_id = auth.uid())
  );

-- Admins can view and manage requests for their organization
CREATE POLICY "Admins can view org requests" ON savings_contribution_requests
  FOR SELECT USING (
    organization_id IN (
      SELECT organization_id FROM organization_admins WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Admins can update org requests" ON savings_contribution_requests
  FOR UPDATE USING (
    organization_id IN (
      SELECT organization_id FROM organization_admins WHERE user_id = auth.uid()
    )
  );

-- Trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_contribution_requests_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_contribution_requests_updated_at ON savings_contribution_requests;
CREATE TRIGGER trigger_update_contribution_requests_updated_at
  BEFORE UPDATE ON savings_contribution_requests
  FOR EACH ROW EXECUTE FUNCTION update_contribution_requests_updated_at();
