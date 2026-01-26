-- Subscription Access Control Enhancements
-- This migration adds support for comprehensive subscription management

-- Add subscription plan selection fields to organizations if not exists
ALTER TABLE organizations 
ADD COLUMN IF NOT EXISTS selected_plan VARCHAR(50),
ADD COLUMN IF NOT EXISTS plan_selection_date TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS plan_confirmed BOOLEAN DEFAULT false;

-- Add subscription usage tracking
CREATE TABLE IF NOT EXISTS subscription_usage (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  tracking_period VARCHAR(20) NOT NULL, -- 'YYYY-MM' format
  member_count INTEGER DEFAULT 0,
  admin_count INTEGER DEFAULT 0,
  sms_sent_count INTEGER DEFAULT 0,
  api_calls_count INTEGER DEFAULT 0,
  storage_used_mb INTEGER DEFAULT 0,
  last_updated TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(organization_id, tracking_period)
);

-- Create index for faster lookups
CREATE INDEX IF NOT EXISTS idx_subscription_usage_org_period 
ON subscription_usage(organization_id, tracking_period);

-- Add subscription change history
CREATE TABLE IF NOT EXISTS subscription_changes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  previous_plan VARCHAR(50),
  new_plan VARCHAR(50) NOT NULL,
  changed_by UUID REFERENCES auth.users(id),
  change_reason TEXT,
  change_type VARCHAR(20), -- 'upgrade', 'downgrade', 'renewal', 'cancellation'
  effective_date TIMESTAMPTZ NOT NULL,
  previous_end_date TIMESTAMPTZ,
  new_end_date TIMESTAMPTZ,
  price_paid_kobo BIGINT,
  payment_id UUID REFERENCES subscription_payments(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create index for subscription history
CREATE INDEX IF NOT EXISTS idx_subscription_changes_org 
ON subscription_changes(organization_id, created_at DESC);

-- Add feature flags to organizations
CREATE TABLE IF NOT EXISTS organization_features (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  feature_key VARCHAR(100) NOT NULL,
  is_enabled BOOLEAN DEFAULT true,
  enabled_by UUID REFERENCES auth.users(id),
  enabled_at TIMESTAMPTZ,
  disabled_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(organization_id, feature_key)
);

-- Create index for feature flags
CREATE INDEX IF NOT EXISTS idx_org_features_lookup 
ON organization_features(organization_id, feature_key, is_enabled);

-- Add subscription alerts
CREATE TABLE IF NOT EXISTS subscription_alerts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  alert_type VARCHAR(50) NOT NULL, -- 'expiring_soon', 'expired', 'limit_reached', 'usage_warning'
  alert_message TEXT NOT NULL,
  is_read BOOLEAN DEFAULT false,
  is_dismissed BOOLEAN DEFAULT false,
  severity VARCHAR(20) DEFAULT 'info', -- 'info', 'warning', 'critical'
  action_required BOOLEAN DEFAULT false,
  action_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  read_at TIMESTAMPTZ,
  dismissed_at TIMESTAMPTZ
);

-- Create index for alerts
CREATE INDEX IF NOT EXISTS idx_subscription_alerts_org 
ON subscription_alerts(organization_id, is_read, is_dismissed, created_at DESC);

-- Function to track subscription usage
CREATE OR REPLACE FUNCTION track_subscription_usage(
  org_id UUID,
  period VARCHAR(20)
) RETURNS void AS $$
BEGIN
  INSERT INTO subscription_usage (
    organization_id,
    tracking_period,
    member_count,
    admin_count,
    last_updated
  )
  SELECT 
    org_id,
    period,
    (SELECT COUNT(*) FROM members WHERE organization_id = org_id AND status = 'active'),
    (SELECT COUNT(*) FROM cooperative_users WHERE organization_id = org_id AND status = 'active'),
    NOW()
  ON CONFLICT (organization_id, tracking_period)
  DO UPDATE SET
    member_count = EXCLUDED.member_count,
    admin_count = EXCLUDED.admin_count,
    last_updated = NOW();
END;
$$ LANGUAGE plpgsql;

-- Function to check subscription limits
CREATE OR REPLACE FUNCTION check_subscription_limits(
  org_id UUID,
  limit_type VARCHAR(50)
) RETURNS JSONB AS $$
DECLARE
  org_record RECORD;
  current_count INTEGER;
  max_limit INTEGER;
  result JSONB;
BEGIN
  -- Get organization details
  SELECT * INTO org_record FROM organizations WHERE id = org_id;
  
  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'Organization not found');
  END IF;
  
  -- Determine limits based on plan
  CASE org_record.subscription_plan
    WHEN 'trial' THEN max_limit := 10;
    WHEN 'basic_monthly', 'basic_annual' THEN max_limit := 100;
    WHEN 'standard_monthly', 'standard_annual' THEN max_limit := 500;
    WHEN 'premium_monthly', 'premium_annual' THEN max_limit := NULL; -- Unlimited
    ELSE max_limit := 10;
  END CASE;
  
  -- Get current count based on limit type
  IF limit_type = 'members' THEN
    SELECT COUNT(*) INTO current_count FROM members 
    WHERE organization_id = org_id AND status = 'active';
  ELSIF limit_type = 'admins' THEN
    SELECT COUNT(*) INTO current_count FROM cooperative_users 
    WHERE organization_id = org_id AND status = 'active';
    -- Admin limit varies by plan
    CASE org_record.subscription_plan
      WHEN 'trial', 'basic_monthly', 'basic_annual' THEN max_limit := 1;
      WHEN 'standard_monthly', 'standard_annual' THEN max_limit := 5;
      WHEN 'premium_monthly', 'premium_annual' THEN max_limit := NULL;
      ELSE max_limit := 1;
    END CASE;
  ELSE
    RETURN jsonb_build_object('error', 'Invalid limit type');
  END IF;
  
  -- Build result
  result := jsonb_build_object(
    'current_count', current_count,
    'max_limit', max_limit,
    'can_add', (max_limit IS NULL OR current_count < max_limit),
    'plan', org_record.subscription_plan
  );
  
  RETURN result;
END;
$$ LANGUAGE plpgsql;

-- Function to create subscription alert
CREATE OR REPLACE FUNCTION create_subscription_alert(
  org_id UUID,
  alert_type_param VARCHAR(50),
  message_param TEXT,
  severity_param VARCHAR(20) DEFAULT 'info',
  action_required_param BOOLEAN DEFAULT false,
  action_url_param TEXT DEFAULT NULL
) RETURNS UUID AS $$
DECLARE
  alert_id UUID;
BEGIN
  INSERT INTO subscription_alerts (
    organization_id,
    alert_type,
    alert_message,
    severity,
    action_required,
    action_url
  ) VALUES (
    org_id,
    alert_type_param,
    message_param,
    severity_param,
    action_required_param,
    action_url_param
  ) RETURNING id INTO alert_id;
  
  RETURN alert_id;
END;
$$ LANGUAGE plpgsql;

-- Trigger to track subscription changes
CREATE OR REPLACE FUNCTION log_subscription_change()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD.subscription_plan IS DISTINCT FROM NEW.subscription_plan 
     OR OLD.subscription_end_date IS DISTINCT FROM NEW.subscription_end_date THEN
    
    INSERT INTO subscription_changes (
      organization_id,
      previous_plan,
      new_plan,
      previous_end_date,
      new_end_date,
      effective_date,
      change_type
    ) VALUES (
      NEW.id,
      OLD.subscription_plan,
      NEW.subscription_plan,
      OLD.subscription_end_date,
      NEW.subscription_end_date,
      NOW(),
      CASE 
        WHEN OLD.subscription_plan IS NULL THEN 'initial'
        WHEN NEW.subscription_plan = 'trial' THEN 'trial'
        WHEN OLD.subscription_plan < NEW.subscription_plan THEN 'upgrade'
        WHEN OLD.subscription_plan > NEW.subscription_plan THEN 'downgrade'
        ELSE 'renewal'
      END
    );
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger if not exists
DROP TRIGGER IF EXISTS trigger_log_subscription_change ON organizations;
CREATE TRIGGER trigger_log_subscription_change
  AFTER UPDATE ON organizations
  FOR EACH ROW
  EXECUTE FUNCTION log_subscription_change();

-- Add RLS policies for subscription tables
ALTER TABLE subscription_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_changes ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_features ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_alerts ENABLE ROW LEVEL SECURITY;

-- Allow organizations to view their own usage
CREATE POLICY "Organizations can view own usage"
  ON subscription_usage FOR SELECT
  USING (
    organization_id IN (
      SELECT id FROM organizations 
      WHERE id IN (
        SELECT organization_id FROM cooperative_users 
        WHERE user_id = auth.uid()
      )
    )
  );

-- Allow super admins to view all usage
CREATE POLICY "Super admins can view all usage"
  ON subscription_usage FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM super_admins 
      WHERE user_id = auth.uid() AND status = 'active'
    )
  );

-- Similar policies for other tables
CREATE POLICY "Organizations can view own changes"
  ON subscription_changes FOR SELECT
  USING (
    organization_id IN (
      SELECT id FROM organizations 
      WHERE id IN (
        SELECT organization_id FROM cooperative_users 
        WHERE user_id = auth.uid()
      )
    )
  );

CREATE POLICY "Super admins can manage changes"
  ON subscription_changes FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM super_admins 
      WHERE user_id = auth.uid() AND status = 'active'
    )
  );

CREATE POLICY "Organizations can view own features"
  ON organization_features FOR SELECT
  USING (
    organization_id IN (
      SELECT id FROM organizations 
      WHERE id IN (
        SELECT organization_id FROM cooperative_users 
        WHERE user_id = auth.uid()
      )
    )
  );

CREATE POLICY "Super admins can manage features"
  ON organization_features FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM super_admins 
      WHERE user_id = auth.uid() AND status = 'active'
    )
  );

CREATE POLICY "Organizations can view own alerts"
  ON subscription_alerts FOR ALL
  USING (
    organization_id IN (
      SELECT id FROM organizations 
      WHERE id IN (
        SELECT organization_id FROM cooperative_users 
        WHERE user_id = auth.uid()
      )
    )
  );

CREATE POLICY "Super admins can manage alerts"
  ON subscription_alerts FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM super_admins 
      WHERE user_id = auth.uid() AND status = 'active'
    )
  );

-- Grant necessary permissions
GRANT SELECT, INSERT, UPDATE ON subscription_usage TO authenticated;
GRANT SELECT ON subscription_changes TO authenticated;
GRANT SELECT ON organization_features TO authenticated;
GRANT SELECT, UPDATE ON subscription_alerts TO authenticated;

-- Comments for documentation
COMMENT ON TABLE subscription_usage IS 'Tracks monthly subscription usage metrics for enforcement';
COMMENT ON TABLE subscription_changes IS 'Audit trail of all subscription plan changes';
COMMENT ON TABLE organization_features IS 'Feature flags for granular control over organization capabilities';
COMMENT ON TABLE subscription_alerts IS 'Subscription-related alerts and notifications for organizations';
