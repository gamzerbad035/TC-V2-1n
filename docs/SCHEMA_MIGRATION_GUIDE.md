# Schema Migration Guide
**From:** v1.0.0 (001_create_all_tables.sql)  
**To:** v2.0.0 (002_complete_improved_schema.sql)

## Overview

This guide explains how to migrate from the original schema to the improved v2.0.0 schema with all missing tables, proper constraints, and optimizations.

---

## Pre-Migration Checklist

### 1. Backup Database
\`\`\`bash
# Using Supabase CLI
supabase db dump -f backup_$(date +%Y%m%d_%H%M%S).sql

# Or via pg_dump
pg_dump -h your-supabase-host -U postgres -d postgres > backup.sql
\`\`\`

### 2. Check Current Schema Version
\`\`\`sql
SELECT value FROM system_settings WHERE key = 'schema_version';
\`\`\`

### 3. Review Current Data
\`\`\`sql
-- Check table counts
SELECT 
    schemaname,
    tablename,
    n_live_tup as row_count
FROM pg_stat_user_tables
WHERE schemaname = 'public'
ORDER BY n_live_tup DESC;
\`\`\`

---

## Migration Strategy

### Option A: Fresh Installation (Recommended for new deployments)
\`\`\`bash
# Run the complete schema
psql -h your-host -U postgres -d postgres -f docs/sql/002_complete_improved_schema.sql
\`\`\`

### Option B: Incremental Migration (For existing production systems)

#### Step 1: Add Missing Tables
\`\`\`sql
-- Run this script first to add new tables without affecting existing data
-- See docs/sql/migrations/001_add_missing_tables.sql
\`\`\`

#### Step 2: Add Missing Columns
\`\`\`sql
-- Add new columns to existing tables
-- See docs/sql/migrations/002_add_missing_columns.sql
\`\`\`

#### Step 3: Add Constraints & Indexes
\`\`\`sql
-- Add new constraints and indexes
-- See docs/sql/migrations/003_add_constraints_indexes.sql
\`\`\`

#### Step 4: Enable RLS
\`\`\`sql
-- Enable Row Level Security
-- See docs/sql/migrations/004_enable_rls.sql
\`\`\`

---

## New Tables Added

### Critical Tables (Must Add)
1. ✅ **phone_verifications** - OTP management
2. ✅ **login_history** - Login tracking and security
3. ✅ **sms_logs** - SMS delivery tracking
4. ✅ **email_logs** - Email delivery tracking
5. ✅ **subscription_payments** - Payment history
6. ✅ **loan_schedules** - Pre-calculated repayment schedules
7. ✅ **member_documents** - KYC document storage

### Optional Tables (Recommended)
8. ⏱️ **audit_events** - Comprehensive audit logging
9. ⏱️ **api_keys** - API key management
10. ⏱️ **webhooks** - Webhook tracking

---

## Migration Scripts

### Script 1: Add Missing Tables Only
Create file: `docs/sql/migrations/001_add_missing_tables.sql`

\`\`\`sql
-- Add phone_verifications table
CREATE TABLE IF NOT EXISTS phone_verifications (
    -- Copy table definition from docs/sql/002_complete_improved_schema.sql
);

-- Add login_history table
CREATE TABLE IF NOT EXISTS login_history (
    -- Copy table definition from docs/sql/002_complete_improved_schema.sql
);

-- Add sms_logs table
CREATE TABLE IF NOT EXISTS sms_logs (
    -- Copy table definition from docs/sql/002_complete_improved_schema.sql
);

-- Add email_logs table
CREATE TABLE IF NOT EXISTS email_logs (
    -- Copy table definition from docs/sql/002_complete_improved_schema.sql
);

-- Add subscription_payments table
CREATE TABLE IF NOT EXISTS subscription_payments (
    -- Copy table definition from docs/sql/002_complete_improved_schema.sql
);

-- Add loan_schedules table
CREATE TABLE IF NOT EXISTS loan_schedules (
    -- Copy table definition from docs/sql/002_complete_improved_schema.sql
);

-- Add member_documents table
CREATE TABLE IF NOT EXISTS member_documents (
    -- Copy table definition from docs/sql/002_complete_improved_schema.sql
);
\`\`\`

### Script 2: Add Missing Columns
Create file: `docs/sql/migrations/002_add_missing_columns.sql`

\`\`\`sql
-- Add new columns to existing tables

-- Members table enhancements
ALTER TABLE members 
ADD COLUMN IF NOT EXISTS gender TEXT CHECK (gender IN ('male', 'female', 'other')),
ADD COLUMN IF NOT EXISTS bvn TEXT,
ADD COLUMN IF NOT EXISTS kyc_status TEXT DEFAULT 'pending' CHECK (kyc_status IN ('pending', 'verified', 'rejected')),
ADD COLUMN IF NOT EXISTS kyc_verified_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS custom_fields JSONB DEFAULT '{}'::jsonb,
ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ;

-- Organizations table enhancements
ALTER TABLE organizations
ADD COLUMN IF NOT EXISTS settings JSONB DEFAULT '{}'::jsonb,
ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

-- Loans table enhancements
ALTER TABLE loans
ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS reviewed_by UUID,
ADD COLUMN IF NOT EXISTS approved_by UUID,
ADD COLUMN IF NOT EXISTS completion_date TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS last_payment_date TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS next_payment_date TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS missed_payments INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS processing_fee NUMERIC(15, 2) DEFAULT 0,
ADD COLUMN IF NOT EXISTS insurance_fee NUMERIC(15, 2) DEFAULT 0,
ADD COLUMN IF NOT EXISTS late_payment_fee NUMERIC(15, 2) DEFAULT 0,
ADD COLUMN IF NOT EXISTS admin_notes TEXT,
ADD COLUMN IF NOT EXISTS guarantor_member_id UUID REFERENCES members(id) ON DELETE SET NULL;

-- Member wallets enhancements
ALTER TABLE member_wallets
ADD COLUMN IF NOT EXISTS savings_balance NUMERIC(15, 2) DEFAULT 0 CHECK (savings_balance >= 0),
ADD COLUMN IF NOT EXISTS shares_balance NUMERIC(15, 2) DEFAULT 0 CHECK (shares_balance >= 0);

-- Cooperative wallets enhancements
ALTER TABLE cooperative_wallets
ADD COLUMN IF NOT EXISTS available_balance NUMERIC(15, 2) DEFAULT 0,
ADD COLUMN IF NOT EXISTS reserved_balance NUMERIC(15, 2) DEFAULT 0,
ADD COLUMN IF NOT EXISTS outstanding_loans NUMERIC(15, 2) DEFAULT 0;

-- Add indexes for new columns
CREATE INDEX IF NOT EXISTS idx_members_deleted_at ON members(deleted_at) WHERE deleted_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_members_kyc_status ON members(kyc_status);
CREATE INDEX IF NOT EXISTS idx_organizations_deleted_at ON organizations(deleted_at) WHERE deleted_at IS NOT NULL;
\`\`\`

### Script 3: Add Enhanced Indexes
Create file: `docs/sql/migrations/003_add_enhanced_indexes.sql`

\`\`\`sql
-- Composite indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_loans_org_status_date 
ON loans(organization_id, status, application_date DESC);

CREATE INDEX IF NOT EXISTS idx_transactions_member_type_date 
ON transactions(member_id, transaction_type, created_at DESC) 
WHERE member_id IS NOT NULL;

-- Partial indexes for active records
CREATE INDEX IF NOT EXISTS idx_loans_active 
ON loans(organization_id, member_id) 
WHERE status IN ('approved', 'disbursed', 'active');

CREATE INDEX IF NOT EXISTS idx_loans_overdue 
ON loans(organization_id) 
WHERE status = 'active' AND next_payment_date < NOW();

-- JSONB indexes
CREATE INDEX IF NOT EXISTS idx_members_custom_fields 
ON members USING GIN (custom_fields) 
WHERE custom_fields != '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_transactions_metadata 
ON transactions USING GIN (metadata);

-- Email/Phone indexes
CREATE INDEX IF NOT EXISTS idx_members_phone 
ON members(phone) WHERE phone IS NOT NULL;
\`\`\`

### Script 4: Enable Row Level Security
Create file: `docs/sql/migrations/004_enable_rls.sql`

\`\`\`sql
-- Enable RLS on multi-tenant tables
ALTER TABLE members ENABLE ROW LEVEL SECURITY;
ALTER TABLE member_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE loans ENABLE ROW LEVEL SECURITY;
ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE contributions ENABLE ROW LEVEL SECURITY;

-- Create policies
CREATE POLICY "Members can view own data"
    ON members FOR SELECT
    USING (
        auth.uid() = user_id
        OR
        auth.uid() IN (
            SELECT user_id FROM cooperative_users 
            WHERE organization_id = members.organization_id
            AND status = 'active'
        )
    );

-- Add similar policies for other tables...
\`\`\`

---

## Post-Migration Tasks

### 1. Verify Data Integrity
\`\`\`sql
-- Check for NULL foreign keys that should have values
SELECT COUNT(*) FROM loans WHERE member_id IS NULL;
SELECT COUNT(*) FROM transactions WHERE organization_id IS NULL;

-- Verify constraints
SELECT 
    conname as constraint_name,
    conrelid::regclass as table_name,
    pg_get_constraintdef(oid) as definition
FROM pg_constraint
WHERE connamespace = 'public'::regnamespace;
\`\`\`

### 2. Update Application Code

#### Update API Routes
\`\`\`typescript
// Before migrating, update API routes to handle new fields

// Example: app/api/member/auth/register/route.ts
// Add kyc_status, custom_fields handling
const { data: member } = await supabase
  .from("members")
  .insert({
    // ... existing fields
    kyc_status: 'pending',
    custom_fields: customFieldsData || {},
  })
\`\`\`

#### Update Type Definitions
\`\`\`typescript
// lib/types.ts - Add new fields to interfaces

export interface Member {
  // ... existing fields
  gender?: 'male' | 'female' | 'other'
  bvn?: string
  kyc_status: 'pending' | 'verified' | 'rejected'
  kyc_verified_at?: string
  custom_fields?: Record<string, any>
  deleted_at?: string
}
\`\`\`

### 3. Populate New Tables

#### Generate Loan Schedules for Existing Loans
\`\`\`sql
-- Create a function to generate loan schedule
CREATE OR REPLACE FUNCTION generate_loan_schedule(loan_id_param UUID)
RETURNS void AS $$
DECLARE
    loan_record RECORD;
    installment INT;
    due_date_calc DATE;
BEGIN
    SELECT * INTO loan_record FROM loans WHERE id = loan_id_param;
    
    FOR installment IN 1..loan_record.duration_months LOOP
        due_date_calc := loan_record.disbursement_date + (installment || ' months')::INTERVAL;
        
        INSERT INTO loan_schedules (
            loan_id,
            organization_id,
            installment_number,
            due_date,
            principal_amount,
            interest_amount,
            total_amount,
            balance
        ) VALUES (
            loan_record.id,
            loan_record.organization_id,
            installment,
            due_date_calc,
            loan_record.monthly_payment * 0.8, -- Example calculation
            loan_record.monthly_payment * 0.2,
            loan_record.monthly_payment,
            loan_record.monthly_payment
        );
    END LOOP;
END;
$$ LANGUAGE plpgsql;

-- Run for all existing active loans
SELECT generate_loan_schedule(id) FROM loans WHERE status IN ('active', 'disbursed');
\`\`\`

#### Migrate Login Data to Login History
\`\`\`sql
-- If you have existing login data in other tables, migrate it
INSERT INTO login_history (
    user_type,
    email,
    login_status,
    created_at
)
SELECT 
    'member' as user_type,
    email,
    'success' as login_status,
    last_login as created_at
FROM members
WHERE last_login IS NOT NULL;
\`\`\`

### 4. Update Views
\`\`\`sql
-- Refresh materialized views if created
REFRESH MATERIALIZED VIEW CONCURRENTLY member_financial_summary;
REFRESH MATERIALIZED VIEW CONCURRENTLY organization_financial_summary;
\`\`\`

### 5. Test Critical Flows

\`\`\`bash
# Test member registration
curl -X POST http://localhost:3000/api/member/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "cooperativeId": "TEST123",
    "organizationId": "uuid",
    "firstName": "John",
    "lastName": "Doe",
    "email": "test@example.com",
    "phone": "+2348012345678",
    "password": "password123"
  }'

# Test loan application
# Test transactions
# etc.
\`\`\`

---

## Rollback Plan

### If Migration Fails

#### 1. Restore from Backup
\`\`\`bash
psql -h your-host -U postgres -d postgres < backup.sql
\`\`\`

#### 2. Selective Rollback
\`\`\`sql
-- Drop newly added tables
DROP TABLE IF EXISTS phone_verifications CASCADE;
DROP TABLE IF EXISTS login_history CASCADE;
DROP TABLE IF EXISTS sms_logs CASCADE;
-- ... etc

-- Remove added columns
ALTER TABLE members DROP COLUMN IF EXISTS kyc_status CASCADE;
-- ... etc
\`\`\`

---

## Performance Optimization Post-Migration

### 1. Analyze Tables
\`\`\`sql
ANALYZE;
VACUUM ANALYZE;
\`\`\`

### 2. Create Partitions for Large Tables
\`\`\`sql
-- Partition transactions by month for better performance
CREATE TABLE transactions_partitioned (
    LIKE transactions INCLUDING ALL
) PARTITION BY RANGE (created_at);

-- Create monthly partitions
CREATE TABLE transactions_2026_01 PARTITION OF transactions_partitioned
    FOR VALUES FROM ('2026-01-01') TO ('2026-02-01');
\`\`\`

### 3. Monitor Query Performance
\`\`\`sql
-- Enable pg_stat_statements
CREATE EXTENSION IF NOT EXISTS pg_stat_statements;

-- Check slow queries
SELECT 
    query,
    calls,
    mean_exec_time,
    max_exec_time
FROM pg_stat_statements
WHERE mean_exec_time > 100 -- queries taking > 100ms
ORDER BY mean_exec_time DESC
LIMIT 20;
\`\`\`

---

## Troubleshooting

### Issue 1: Foreign Key Violations
\`\`\`sql
-- Find orphaned records
SELECT * FROM loans WHERE member_id NOT IN (SELECT id FROM members);

-- Fix by either deleting or updating
DELETE FROM loans WHERE member_id NOT IN (SELECT id FROM members);
\`\`\`

### Issue 2: Duplicate Data
\`\`\`sql
-- Find duplicates
SELECT email, COUNT(*) 
FROM members 
GROUP BY email 
HAVING COUNT(*) > 1;

-- Remove duplicates (keep oldest)
DELETE FROM members a
USING members b
WHERE a.id > b.id AND a.email = b.email;
\`\`\`

### Issue 3: RLS Blocking Queries
\`\`\`sql
-- Temporarily disable RLS for testing
ALTER TABLE members DISABLE ROW LEVEL SECURITY;

-- Re-enable after fixing policies
ALTER TABLE members ENABLE ROW LEVEL SECURITY;
\`\`\`

---

## Monitoring Checklist

Post-migration, monitor:

- [ ] Database size and growth
- [ ] Query performance (pg_stat_statements)
- [ ] Error logs
- [ ] Application logs
- [ ] API response times
- [ ] User login success rates
- [ ] Transaction processing times

---

## Support

For issues during migration:
- Check Supabase Dashboard > Database > Logs
- Review application error logs
- Check system_logs table for errors
- Contact support at support@trustcoopapp.com

---

*Last Updated: January 18, 2026*
