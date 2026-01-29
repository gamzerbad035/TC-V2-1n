-- Create system_activity_logs table for comprehensive audit tracking
-- This table captures all actions by admins and members across the system

CREATE TABLE IF NOT EXISTS system_activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  
  -- Actor information (who performed the action)
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_name TEXT,
  actor_type TEXT, -- 'admin', 'member', 'staff', 'system'
  
  -- Action details
  action TEXT NOT NULL, -- e.g., "Created Member", "Approved Loan", "Updated Settings"
  action_type TEXT, -- 'create', 'update', 'delete', 'approve', 'reject', 'login', etc.
  action_category TEXT, -- 'member', 'loan', 'transaction', 'settings', etc.
  action_description TEXT,
  
  -- Target information (what was affected)
  target_id UUID, -- ID of the affected entity
  target_type TEXT, -- 'member', 'loan', 'transaction', etc.
  target_name TEXT,
  
  -- Additional context
  details JSONB, -- Additional details about the action
  ip_address TEXT,
  user_agent TEXT,
  
  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  metadata JSONB -- For extensibility
);

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_system_activity_logs_org ON system_activity_logs(organization_id);
CREATE INDEX IF NOT EXISTS idx_system_activity_logs_user ON system_activity_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_system_activity_logs_created_at ON system_activity_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_system_activity_logs_action_type ON system_activity_logs(action_type);
CREATE INDEX IF NOT EXISTS idx_system_activity_logs_actor_type ON system_activity_logs(actor_type);

-- Enable Row Level Security
ALTER TABLE system_activity_logs ENABLE ROW LEVEL SECURITY;

-- Policy: Organization admins can view their organization's logs
CREATE POLICY "Admins can view organization logs" ON system_activity_logs
  FOR SELECT
  USING (
    organization_id IN (
      SELECT organization_id 
      FROM organization_admins 
      WHERE user_id = auth.uid()
    )
  );

-- Policy: System can insert logs (service role)
CREATE POLICY "System can insert logs" ON system_activity_logs
  FOR INSERT
  WITH CHECK (true);

COMMENT ON TABLE system_activity_logs IS 'Comprehensive audit log for all system activities by admins and members';
COMMENT ON COLUMN system_activity_logs.actor_type IS 'Type of user: admin, member, staff, system';
COMMENT ON COLUMN system_activity_logs.action_type IS 'Action category: create, update, delete, approve, reject, login, etc.';
COMMENT ON COLUMN system_activity_logs.details IS 'JSON object with additional context about the action';
