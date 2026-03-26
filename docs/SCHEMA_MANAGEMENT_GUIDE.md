# Schema Management Quick Guide

## When Adding New Database Fields

### Step 1: Create Migration Script
\`\`\`bash
# File: scripts/add_{column}_to_{table}.sql
\`\`\`

### Step 2: Use Conditional Creation
\`\`\`sql
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'your_table' 
        AND column_name = 'your_column'
    ) THEN
        ALTER TABLE your_table ADD COLUMN your_column TEXT;
        COMMENT ON COLUMN your_table.your_column IS 'Description';
    END IF;
END $$;
\`\`\`

### Step 3: Execute Migration
\`\`\`bash
# Via SystemAction tool or directly in Supabase SQL Editor
\`\`\`

### Step 4: Update Application Code
\`\`\`typescript
// Now safe to use the new column
const data = { your_column: "value" }
\`\`\`

---

## Common Schema Errors

### Error Pattern
\`\`\`
Could not find the '{column}' column of '{table}' in the schema cache
\`\`\`

### Solution
1. Check if column exists in database
2. Create migration if missing
3. Execute migration
4. Restart application if needed

---

## Migration Checklist

- [ ] Migration file created in `/scripts/`
- [ ] Uses `IF NOT EXISTS` check
- [ ] Includes column comments
- [ ] Tested on development database
- [ ] Documented in COMPLETE_SCHEMA_RESOLUTION.md
- [ ] Executed via SystemAction
- [ ] Verified in database
- [ ] Application tested with new schema

---

## Quick Reference

### Current Complete Schemas

**Members Table:** id, email, full_name, phone, date_of_birth, address, bank_name, bank_account_name, bank_account_number, bank_code, occupation, employer, monthly_income, next_of_kin_name, next_of_kin_phone, next_of_kin_relationship, organization_id, status

**Savings Plans Table:** id, member_id, organization_id, plan_name, description, target_amount, current_amount, start_date, target_date, auto_debit_enabled, auto_debit_amount, auto_debit_frequency, lock_until_target, status

---

## Contact

For schema issues, refer to `/docs/COMPLETE_SCHEMA_RESOLUTION.md`
