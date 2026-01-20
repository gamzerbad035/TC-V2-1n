# Domain Configuration Guide

## Setting Up Your Domain

The CoopEasy system uses the `NEXT_PUBLIC_SITE_URL` environment variable to generate URLs throughout the application. This is critical for:

- Staff login URLs
- Member signup links
- Email notifications
- Password reset links
- OAuth redirects

## Configuration Steps

### 1. Set Environment Variable in Vercel

1. Go to your Vercel project dashboard
2. Navigate to **Settings** → **Environment Variables**
3. Add the following variable:
   - **Key**: `NEXT_PUBLIC_SITE_URL`
   - **Value**: `https://www.coopeasyapp.com`
   - **Environment**: Select all (Production, Preview, Development)

### 2. Update Local Development

Create or update your `.env.local` file in the project root:

\`\`\`env
NEXT_PUBLIC_SITE_URL=https://www.coopeasyapp.com
NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL=https://www.coopeasyapp.com
\`\`\`

### 3. Redeploy Your Application

After setting the environment variable:

\`\`\`bash
# Trigger a new deployment
git commit --allow-empty -m "Update domain configuration"
git push
\`\`\`

Or redeploy from Vercel dashboard:
1. Go to **Deployments**
2. Click on the latest deployment
3. Click **⋮** → **Redeploy**

## Verification

After deployment, verify the domain is being used correctly:

1. **Check Staff URLs**: Go to Cooperative Dashboard → Staff Management
   - All login URLs should show `https://www.coopeasyapp.com/...`
   
2. **Check Email Links**: Trigger a password reset
   - Links should point to `www.coopeasyapp.com`

3. **Check Member Signup**: Go to Cooperative Dashboard
   - Member signup URL should use the correct domain

## Troubleshooting

### URLs still showing old domain

**Solution**: Clear your browser cache and hard refresh (Ctrl+Shift+R or Cmd+Shift+R)

### Environment variable not taking effect

**Solution**: 
1. Verify the variable is set in Vercel dashboard
2. Ensure it's set for all environments (Production, Preview, Development)
3. Redeploy the application
4. Wait 1-2 minutes for the deployment to complete

### Mixed domains in different parts of the app

**Solution**: 
1. Check if `NEXT_PUBLIC_SITE_URL` is set correctly in Vercel
2. Ensure the variable name is exactly `NEXT_PUBLIC_SITE_URL` (case-sensitive)
3. Redeploy and clear browser cache

## Domain Update Checklist

- [ ] Set `NEXT_PUBLIC_SITE_URL` in Vercel environment variables
- [ ] Set `NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL` in Vercel environment variables
- [ ] Update `.env.local` for local development
- [ ] Redeploy application from Vercel
- [ ] Clear browser cache
- [ ] Verify staff login URLs
- [ ] Test email links (password reset, signup confirmations)
- [ ] Verify member signup URLs

## Current Domain

**Production**: https://www.coopeasyapp.com

This domain should be reflected in all generated URLs across the application.
