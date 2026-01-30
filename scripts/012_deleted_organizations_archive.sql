-- =====================================================
-- CREATE DELETED ORGANIZATIONS ARCHIVE TABLE
-- =====================================================
-- This table stores data from deleted organizations for audit and recovery purposes

CREATE TABLE IF NOT EXISTS deleted_organizations_archive (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  organization_name TEXT NOT NULL,
  cooperative_id TEXT,
  email TEXT,
  phone TEXT,
  subscription_plan TEXT,
  subscription_status TEXT,
  deleted_by UUID NOT NULL,
  deleted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reason TEXT,
  organization_data JSONB, -- Full organization record as JSON
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Add indexes for querying
CREATE INDEX IF NOT EXISTS idx_deleted_orgs_deleted_at ON deleted_organizations_archive(deleted_at DESC);
CREATE INDEX IF NOT EXISTS idx_deleted_orgs_cooperative_id ON deleted_organizations_archive(cooperative_id);
CREATE INDEX IF NOT EXISTS idx_deleted_orgs_deleted_by ON deleted_organizations_archive(deleted_by);

-- Enable RLS
ALTER TABLE deleted_organizations_archive ENABLE ROW LEVEL SECURITY;

-- Only super admins can view/manage deleted organizations archive
CREATE POLICY "Super admins can manage deleted organizations archive"
ON deleted_organizations_archive
FOR ALL
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM super_admins WHERE user_id = auth.uid()
  )
);

-- Add subscription_change_history table if not exists (for tracking upgrades/downgrades)
CREATE TABLE IF NOT EXISTS subscription_change_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  old_plan TEXT,
  new_plan TEXT NOT NULL,
  change_type TEXT NOT NULL CHECK (change_type IN ('upgrade', 'downgrade', 'renewal', 'extension', 'cancellation')),
  requested_by UUID,
  approved_by UUID,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'rejected', 'cancelled')),
  amount DECIMAL(12, 2),
  payment_reference TEXT,
  payment_method TEXT,
  notes TEXT,
  old_end_date TIMESTAMPTZ,
  new_end_date TIMESTAMPTZ,
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Add indexes for subscription history
CREATE INDEX IF NOT EXISTS idx_sub_history_org ON subscription_change_history(organization_id);
CREATE INDEX IF NOT EXISTS idx_sub_history_status ON subscription_change_history(status);
CREATE INDEX IF NOT EXISTS idx_sub_history_created ON subscription_change_history(created_at DESC);

-- Enable RLS on subscription history
ALTER TABLE subscription_change_history ENABLE ROW LEVEL SECURITY;

-- Policy for subscription history
CREATE POLICY "Org admins and super admins can view subscription history"
ON subscription_change_history
FOR SELECT
TO authenticated
USING (
  organization_id IN (
    SELECT organization_id FROM organization_admins WHERE user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM super_admins WHERE user_id = auth.uid()
  )
);

CREATE POLICY "Super admins can manage subscription history"
ON subscription_change_history
FOR ALL
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM super_admins WHERE user_id = auth.uid()
  )
);

-- Display created tables
SELECT 'Archive and history tables created successfully' as status;
