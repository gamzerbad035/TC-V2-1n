-- Migration: Update Subscription Plans to 3-Tier Structure
-- Description: Updates subscription plan types to Basic, Standard, Premium with monthly and annual billing
-- Created: 2026-01-26

-- Step 1: Drop existing constraint on subscription_plan
ALTER TABLE organizations DROP CONSTRAINT IF EXISTS organizations_subscription_plan_check;

-- Step 2: Add new constraint with updated plan types
ALTER TABLE organizations ADD CONSTRAINT organizations_subscription_plan_check 
  CHECK (subscription_plan IN (
    'trial',
    'basic_monthly',
    'basic_annual',
    'standard_monthly',
    'standard_annual',
    'premium_monthly',
    'premium_annual'
  ));

-- Step 3: Create or update subscription_plan_configs table
CREATE TABLE IF NOT EXISTS subscription_plan_configs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    tier TEXT NOT NULL CHECK (tier IN ('trial', 'basic', 'standard', 'premium')),
    description TEXT,
    price_kobo BIGINT NOT NULL,
    price_naira INTEGER NOT NULL,
    currency TEXT DEFAULT 'NGN',
    duration_months INTEGER NOT NULL,
    max_members INTEGER, -- NULL means unlimited
    max_admins INTEGER, -- NULL means unlimited
    sms_quota INTEGER, -- NULL means unlimited, 0 means none
    features JSONB,
    is_active BOOLEAN DEFAULT true,
    is_featured BOOLEAN DEFAULT false,
    display_order INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Step 4: Insert plan configurations
INSERT INTO subscription_plan_configs (code, name, tier, description, price_kobo, price_naira, duration_months, max_members, max_admins, sms_quota, display_order, is_featured, features) VALUES

-- Trial Plan
('trial', 'Free Trial', 'trial', '14-day free trial', 0, 0, 0, 10, 1, 0, 0, false, 
 '["Basic member management", "Basic savings tracking", "Email support"]'::jsonb),

-- Basic Plans
('basic_monthly', 'Basic - Monthly', 'basic', 'For small cooperatives up to 100 members', 3000000, 30000, 1, 100, 1, 0, 1, false,
 '["Up to 100 members", "Member registration & management", "Basic savings tracking", "Basic loan management", "Monthly financial summary", "1 admin user", "Email support", "Basic offline mode"]'::jsonb),

('basic_annual', 'Basic - Annual', 'basic', 'For small cooperatives up to 100 members', 36000000, 360000, 12, 100, 1, 0, 2, false,
 '["Up to 100 members", "Member registration & management", "Basic savings tracking", "Basic loan management", "Monthly financial summary", "1 admin user", "Email support", "Basic offline mode"]'::jsonb),

-- Standard Plans (Most Popular)
('standard_monthly', 'Standard - Monthly', 'standard', 'For medium cooperatives up to 500 members', 7000000, 70000, 1, 500, 5, 500, 3, false,
 '["Up to 500 members", "Everything in Basic, plus:", "Unlimited savings & loan products", "SMS notifications (500 SMS/month)", "Advanced reporting & analytics", "Up to 5 admin users", "Role-based access", "Printable receipts & statements", "Full offline mode with sync", "Priority email & phone support", "Data export (Excel, PDF)", "Loan guarantor management", "Contribution tracking"]'::jsonb),

('standard_annual', 'Standard - Annual', 'standard', 'For medium cooperatives up to 500 members', 84000000, 840000, 12, 500, 5, 6000, 4, true,
 '["Up to 500 members", "Everything in Basic, plus:", "Unlimited savings & loan products", "SMS notifications (500 SMS/month)", "Advanced reporting & analytics", "Up to 5 admin users", "Role-based access", "Printable receipts & statements", "Full offline mode with sync", "Priority email & phone support", "Data export (Excel, PDF)", "Loan guarantor management", "Contribution tracking", "Save ₦20,000 annually"]'::jsonb),

-- Premium Plans
('premium_monthly', 'Premium - Monthly', 'premium', 'For large cooperatives with unlimited members', 10000000, 100000, 1, NULL, NULL, NULL, 5, false,
 '["Unlimited members", "Everything in Standard, plus:", "Unlimited SMS notifications", "Unlimited admin users", "Multi-branch/chapter management", "Advanced audit trail", "Custom reports", "Regulatory compliance reports", "Dedicated account manager", "Priority phone & WhatsApp support", "Training sessions (virtual)", "API access for integrations", "Custom branding (logo, colors)", "Bank integration (where available)", "Annual data backup to USB/drive"]'::jsonb),

('premium_annual', 'Premium - Annual', 'premium', 'For large cooperatives with unlimited members', 120000000, 1200000, 12, NULL, NULL, NULL, 6, false,
 '["Unlimited members", "Everything in Standard, plus:", "Unlimited SMS notifications", "Unlimited admin users", "Multi-branch/chapter management", "Advanced audit trail", "Custom reports", "Regulatory compliance reports", "Dedicated account manager", "Priority phone & WhatsApp support", "Training sessions (virtual)", "API access for integrations", "Custom branding (logo, colors)", "Bank integration (where available)", "Annual data backup to USB/drive", "Save ₦50,000 annually"]'::jsonb)

ON CONFLICT (code) DO UPDATE SET
    name = EXCLUDED.name,
    tier = EXCLUDED.tier,
    description = EXCLUDED.description,
    price_kobo = EXCLUDED.price_kobo,
    price_naira = EXCLUDED.price_naira,
    duration_months = EXCLUDED.duration_months,
    max_members = EXCLUDED.max_members,
    max_admins = EXCLUDED.max_admins,
    sms_quota = EXCLUDED.sms_quota,
    display_order = EXCLUDED.display_order,
    is_featured = EXCLUDED.is_featured,
    features = EXCLUDED.features,
    updated_at = NOW();

-- Step 5: Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_subscription_plan_configs_tier ON subscription_plan_configs(tier);
CREATE INDEX IF NOT EXISTS idx_subscription_plan_configs_is_active ON subscription_plan_configs(is_active);
CREATE INDEX IF NOT EXISTS idx_subscription_plan_configs_display_order ON subscription_plan_configs(display_order);

-- Step 6: Add organization tier column for easier querying
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS subscription_tier TEXT 
  CHECK (subscription_tier IN ('trial', 'basic', 'standard', 'premium'));

-- Step 7: Create index on subscription_tier
CREATE INDEX IF NOT EXISTS idx_organizations_subscription_tier ON organizations(subscription_tier);

-- Step 8: Create function to automatically update subscription_tier based on subscription_plan
CREATE OR REPLACE FUNCTION update_subscription_tier()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.subscription_plan IS NULL THEN
    NEW.subscription_tier := NULL;
  ELSIF NEW.subscription_plan = 'trial' THEN
    NEW.subscription_tier := 'trial';
  ELSIF NEW.subscription_plan LIKE 'basic_%' THEN
    NEW.subscription_tier := 'basic';
  ELSIF NEW.subscription_plan LIKE 'standard_%' THEN
    NEW.subscription_tier := 'standard';
  ELSIF NEW.subscription_plan LIKE 'premium_%' THEN
    NEW.subscription_tier := 'premium';
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Step 9: Create trigger to automatically update tier when plan changes
DROP TRIGGER IF EXISTS set_subscription_tier ON organizations;
CREATE TRIGGER set_subscription_tier
  BEFORE INSERT OR UPDATE OF subscription_plan ON organizations
  FOR EACH ROW
  EXECUTE FUNCTION update_subscription_tier();

-- Step 10: Update existing records to set tier based on current plan
UPDATE organizations SET subscription_tier = 'trial' WHERE subscription_plan = 'trial' OR subscription_plan IS NULL;
UPDATE organizations SET subscription_tier = 'basic' WHERE subscription_plan LIKE 'basic_%';
UPDATE organizations SET subscription_tier = 'standard' WHERE subscription_plan LIKE 'standard_%';
UPDATE organizations SET subscription_tier = 'premium' WHERE subscription_plan LIKE 'premium_%';

-- Step 11: Update old plans to new structure (optional migration)
-- Migrate old plans to new structure if any exist
UPDATE organizations SET subscription_plan = 'basic_monthly' WHERE subscription_plan = 'monthly';
UPDATE organizations SET subscription_plan = 'basic_annual' WHERE subscription_plan = '3_months';
UPDATE organizations SET subscription_plan = 'standard_annual' WHERE subscription_plan IN ('6_months', 'annual', '1_year');

-- Success message
DO $$
BEGIN
  RAISE NOTICE 'Subscription plan migration completed successfully';
  RAISE NOTICE 'New plans: trial, basic_monthly, basic_annual, standard_monthly, standard_annual, premium_monthly, premium_annual';
END
$$;
