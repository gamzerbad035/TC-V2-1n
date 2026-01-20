# Per-Cooperative Paystack Configuration Guide

This guide explains how to configure separate Paystack accounts for each cooperative in the TrustCoop system.

## Overview

The TrustCoop platform supports per-cooperative Paystack API keys, allowing each cooperative to:
- Use their own Paystack account
- Receive payments directly to their own bank account
- Manage their own payment settings
- Isolate payment data between cooperatives

## Current Configuration Status

### Global Paystack Keys (Fallback)

The system has global Paystack keys configured as environment variables:
- `PAYSTACK_SECRET_KEY` - ✓ Configured
- `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY` - ✓ Configured

These are used as fallback when a cooperative hasn't configured their own keys.

### Per-Cooperative Keys

Each cooperative can configure their own keys in the `paystack_settings` table:
- `secret_key` - Paystack secret key (sk_test_xxx or sk_live_xxx)
- `public_key` - Paystack public key (pk_test_xxx or pk_live_xxx)
- `webhook_secret` - Webhook signing secret (optional)
- `is_enabled` - Enable/disable Paystack for the cooperative

## How the System Selects Keys

The payment system follows this priority:

1. **Check cooperative-specific settings** - If the cooperative has configured their own Paystack keys in `paystack_settings` table, use those
2. **Fallback to global keys** - If no cooperative keys are found, use the global environment variable keys

This ensures:
- New cooperatives can start using payments immediately (global keys)
- Cooperatives can migrate to their own accounts when ready
- No disruption to existing payment flows

## Setting Up Per-Cooperative Paystack

### Step 1: Get Paystack API Keys

Each cooperative admin should:

1. Visit [Paystack](https://paystack.com/) and create an account
2. Verify their business
3. Get API keys from Settings > Developer/API
4. Note down:
   - Public Key (starts with `pk_test_` or `pk_live_`)
   - Secret Key (starts with `sk_test_` or `sk_live_`)

### Step 2: Configure in Database

Super admin or cooperative admin can add keys via the Paystack Settings page:

**Via UI (Recommended):**
1. Navigate to `/auth/cooperative/settings/paystack`
2. Enter the Paystack keys
3. Click "Save Settings"
4. Test the configuration

**Via SQL (Advanced):**
\`\`\`sql
INSERT INTO paystack_settings (
  organization_id,
  secret_key,
  public_key,
  is_enabled
) VALUES (
  'your-org-uuid-here',
  'sk_test_your_secret_key',
  'pk_test_your_public_key',
  true
);
\`\`\`

### Step 3: Verify Configuration

To verify the setup is working:

1. Make a test deposit as a member
2. Check that the payment goes to the correct Paystack account
3. Verify the transaction appears in the cooperative's Paystack dashboard

## Webhook Configuration

Each cooperative should configure webhooks in their Paystack dashboard:

**Webhook URL:** `https://trustcoopapp.com/api/webhooks/paystack`

**Events to subscribe:**
- charge.success
- transfer.success
- transfer.failed

The webhook handler automatically identifies the cooperative based on metadata.

## Migration from Global to Per-Cooperative

To migrate an existing cooperative from global keys to their own:

1. Ensure the cooperative has their Paystack account ready
2. Add their keys to `paystack_settings` table
3. Set `is_enabled = true`
4. Test with a small transaction
5. Once verified, all future transactions use the new keys

Previous transactions using global keys remain accessible and valid.

## Security Best Practices

1. **Never share secret keys** - Each cooperative should only access their own keys
2. **Use test keys in development** - Only use live keys in production
3. **Rotate keys if compromised** - Update keys immediately if leaked
4. **Enable 2FA on Paystack** - Protect the Paystack dashboard access
5. **Restrict database access** - Only super admins should access `paystack_settings` table directly

## Troubleshooting

### Payments not working after adding cooperative keys

1. Check that keys are correct (no extra spaces)
2. Verify `is_enabled = true` in database
3. Check debug logs for `[v0] Fetching Paystack settings` messages
4. Ensure keys are for the correct environment (test vs live)

### Webhook not receiving events

1. Verify webhook URL is configured in Paystack dashboard
2. Check webhook secret matches
3. Test webhook endpoint: `POST /api/webhooks/paystack`
4. Review server logs for incoming webhook calls

### Want to switch back to global keys

Simply set `is_enabled = false` in the `paystack_settings` record, or delete the record. The system will automatically fallback to global keys.

## API Endpoints

### Get Cooperative Paystack Settings
\`\`\`
GET /api/cooperative/settings/paystack
Authorization: Cooperative admin session required
\`\`\`

### Update Cooperative Paystack Settings
\`\`\`
PUT /api/cooperative/settings/paystack
Authorization: Cooperative admin session required
Body: { secret_key, public_key, webhook_secret, is_enabled }
\`\`\`

## Questions?

Contact TrustCoop support or refer to the main documentation at `/docs`.
