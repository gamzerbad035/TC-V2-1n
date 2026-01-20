# CRON_SECRET Setup Guide

## What is CRON_SECRET?

`CRON_SECRET` is a security token used to authenticate requests to your cron job endpoints. It prevents unauthorized users from triggering automated tasks like loan repayments.

## How to Generate and Set CRON_SECRET

### Step 1: Generate a Secure Random String

You can use any of these methods to generate a secure random string:

**Option 1: Using Node.js (in your terminal)**
\`\`\`bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
\`\`\`

**Option 2: Using OpenSSL (in your terminal)**
\`\`\`bash
openssl rand -hex 32
\`\`\`

**Option 3: Using an Online Generator**
- Go to https://www.uuidgenerator.net/
- Or use: https://generate-secret.vercel.app/32
- Copy the generated string

### Step 2: Add to Vercel Environment Variables

1. **In v0 Chat Interface:**
   - Click the **Vars** section in the in-chat sidebar (left side)
   - Click **"Add Environment Variable"**
   - Name: `CRON_SECRET`
   - Value: Paste your generated secret string
   - Click **Save**

2. **In Vercel Dashboard (Alternative):**
   - Go to your project at https://vercel.com
   - Click **Settings** → **Environment Variables**
   - Add:
     - Key: `CRON_SECRET`
     - Value: Your generated secret
   - Click **Save**

3. **Redeploy your application** to apply the changes

### Step 3: Configure Vercel Cron Jobs

After deploying, go to your Vercel project:
1. Click **Settings** → **Cron Jobs**
2. Add a new cron job:
   - **Name**: Daily Loan Repayment
   - **Path**: `/api/cron/process-loan-repayments`
   - **Schedule**: `0 2 * * *` (runs at 2 AM daily)
   - **Headers**:
     - Name: `Authorization`
     - Value: `Bearer YOUR_CRON_SECRET_HERE`

## Security Best Practices

✅ **DO:**
- Generate a long, random string (at least 32 characters)
- Keep it secret and don't commit it to git
- Use different secrets for development and production
- Rotate the secret periodically

❌ **DON'T:**
- Use simple passwords like "password123"
- Share the secret publicly
- Hardcode it in your code
- Use the same secret across multiple projects

## How It Works

The cron endpoint checks the `Authorization` header:

\`\`\`typescript
const authHeader = request.headers.get("authorization");
const token = authHeader?.replace("Bearer ", "");

if (token !== process.env.CRON_SECRET) {
  return NextResponse.json(
    { error: "Unauthorized" },
    { status: 401 }
  );
}
\`\`\`

This ensures only Vercel's cron service (with the correct secret) can trigger the automated loan repayments.

## Testing Your Cron Job

Once configured, you can manually test it:

\`\`\`bash
curl -X POST https://trustcoopapp.com/api/cron/process-loan-repayments \
  -H "Authorization: Bearer YOUR_CRON_SECRET_HERE"
\`\`\`

You should see a JSON response with the number of repayments processed.

## Current Status

✅ **RESEND_API_KEY** - Already configured
⏳ **CRON_SECRET** - Needs to be set up

Once you add the `CRON_SECRET`, the automated loan repayment system will be fully operational!
