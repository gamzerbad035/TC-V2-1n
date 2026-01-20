#!/usr/bin/env node

/**
 * Generate Secrets for Super Admin Authentication
 * 
 * This script generates all the required secrets for super admin authentication.
 * Run with: node scripts/generate-secrets.js
 */

const crypto = require('crypto');

console.log('\n' + '='.repeat(70));
console.log('  SUPER ADMIN AUTHENTICATION - SECRET GENERATOR');
console.log('='.repeat(70) + '\n');

// Generate JWT Secret (32 bytes base64)
const jwtSecret = crypto.randomBytes(32).toString('base64');

// Generate MFA Secret (32 bytes hex)
const mfaSecret = crypto.randomBytes(32).toString('hex');

// Generate Session Secret (32 bytes base64)
const sessionSecret = crypto.randomBytes(32).toString('base64');

console.log('Copy and paste these into your .env.local or Vercel Environment Variables:\n');

console.log('# Required - Super Admin JWT Secret');
console.log(`SUPER_ADMIN_JWT_SECRET=${jwtSecret}\n`);

console.log('# Optional - Enable Multi-Factor Authentication');
console.log('SUPER_ADMIN_MFA_ENABLED=false  # Set to "true" to enable MFA\n');

console.log('# Optional - MFA Secret (only needed if MFA is enabled)');
console.log(`MFA_SECRET=${mfaSecret}\n`);

console.log('# Optional - Session Secret for additional encryption');
console.log(`SESSION_SECRET=${sessionSecret}\n`);

console.log('='.repeat(70));
console.log('  SECURITY RECOMMENDATIONS');
console.log('='.repeat(70) + '\n');

console.log('1. Store these secrets securely (password manager recommended)');
console.log('2. Never commit these to version control');
console.log('3. Use different secrets for development and production');
console.log('4. Rotate secrets every 90 days in production');
console.log('5. Enable MFA for production super admin accounts\n');

console.log('='.repeat(70));
console.log('  NEXT STEPS');
console.log('='.repeat(70) + '\n');

console.log('1. Add secrets to Vercel:');
console.log('   - Go to: https://vercel.com/[your-project]/settings/environment-variables');
console.log('   - Add each variable listed above');
console.log('   - Redeploy your application\n');

console.log('2. Or for local development, create .env.local:');
console.log('   - Copy the variables above into .env.local');
console.log('   - Restart your development server\n');

console.log('3. Set up database tables:');
console.log('   - Run: docs/sql/006_create_super_admin_tables.sql in Supabase\n');

console.log('4. Create your first super admin:');
console.log('   - See: docs/SUPER_ADMIN_SETUP_GUIDE.md\n');

console.log('='.repeat(70) + '\n');
