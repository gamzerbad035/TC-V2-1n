# Scripts

Utility scripts for TrustCoop system setup and maintenance.

## Available Scripts

### Generate Secrets

Generate all required secrets for super admin authentication.

\`\`\`bash
node scripts/generate-secrets.js
\`\`\`

This will output:
- `SUPER_ADMIN_JWT_SECRET` - Required for super admin JWT tokens
- `MFA_SECRET` - Required if MFA is enabled
- `SESSION_SECRET` - Optional additional encryption

**Output Example:**
\`\`\`
======================================================================
  SUPER ADMIN AUTHENTICATION - SECRET GENERATOR
======================================================================

Copy and paste these into your .env.local or Vercel Environment Variables:

# Required - Super Admin JWT Secret
SUPER_ADMIN_JWT_SECRET=abc123...

# Optional - Enable Multi-Factor Authentication
SUPER_ADMIN_MFA_ENABLED=false

# Optional - MFA Secret (only needed if MFA is enabled)
MFA_SECRET=def456...
\`\`\`

## Using the Generated Secrets

### For Local Development

1. Create `.env.local` in project root
2. Paste the generated secrets
3. Restart your development server

\`\`\`bash
# .env.local
SUPER_ADMIN_JWT_SECRET=your_generated_secret
SUPER_ADMIN_MFA_ENABLED=false
MFA_SECRET=your_generated_mfa_secret
\`\`\`

### For Production (Vercel)

1. Go to Vercel Dashboard
2. Navigate to: Settings → Environment Variables
3. Add each variable
4. Select: Production, Preview, Development
5. Redeploy application

## Next Steps

After generating secrets:

1. **Set up database tables**
   - Run: `/docs/sql/006_create_super_admin_tables.sql` in Supabase SQL Editor

2. **Create super admin user**
   - Follow: `/docs/SUPER_ADMIN_SETUP_GUIDE.md`

3. **Test login**
   - Navigate to: `https://yourdomain.com/auth/super_admin/login`

## Additional Resources

- Full Setup Guide: `/docs/SUPER_ADMIN_SETUP_GUIDE.md`
- Authentication System: `/docs/SUPER_ADMIN_AUTH_SYSTEM.md`
- Database Setup: `/docs/sql/006_create_super_admin_tables.sql`
