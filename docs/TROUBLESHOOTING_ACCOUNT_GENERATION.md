# Troubleshooting Account Number Generation

## Common Issues and Solutions

### Issue: "Member not found" Error

**Symptoms:**
- Error message: "Member not found. Please log out and log in again"
- Account number doesn't generate when clicking the button

**Root Causes:**
1. **Stale session cookie** - The session cookie may have expired or contains outdated data
2. **Database sync issue** - The member record exists but the session references a non-existent ID

**Solutions:**

#### Step 1: Clear Browser Cache and Cookies
1. Open browser DevTools (F12)
2. Go to Application tab > Storage > Clear site data
3. Close browser completely
4. Reopen and try logging in again

#### Step 2: Check Debug Logs
After clicking "Generate Account Number", check the browser console for `[v0]` prefixed logs:

\`\`\`
[v0] Creating virtual account - button clicked
[v0] Sending POST request to /api/member/virtual-account
[v0] Response status: 404
[v0] Error creating account: Member not found
\`\`\`

If you see NO `[v0]` logs at all, the button click isn't being registered.

#### Step 3: Server-Side Logs
On the server (check Vercel logs or console), you should see:

\`\`\`
[v0] ========================================
[v0] Virtual account generation request received
[v0] Session retrieved successfully
[v0] - Member Database ID: xxx-xxx-xxx
[v0] Strategy 1: Looking up by database ID
[v0] ✅ Strategy 1 SUCCESS: Found member
\`\`\`

If Strategy 1 fails, check subsequent strategies.

### Issue: Paystack Integration Errors

**Error:** "Payment system not configured"

**Solution:**
1. Verify `PAYSTACK_SECRET_KEY` is set in environment variables
2. Check cooperative-specific Paystack settings in database
3. Contact cooperative admin to configure Paystack

### Issue: Session Cookie Not Being Set

**Symptoms:**
- Logs show session being created but getMemberSession() returns null
- User can login but immediately redirected back to login

**Solution:**
1. Check cookie settings in browser DevTools > Application > Cookies
2. Verify `member_session` cookie exists and has correct domain
3. Ensure `httpOnly`, `secure`, and `sameSite` settings are correct

## Testing Checklist

- [ ] Member can log in successfully
- [ ] Success toast appears after login
- [ ] Dashboard loads without redirecting to login
- [ ] Wallet page loads and displays member info
- [ ] Clicking "Generate Account Number" shows loading state
- [ ] Server logs show all lookup strategies
- [ ] Account number appears after generation
- [ ] Account details can be copied

## Environment Variables Required

\`\`\`bash
# Required for virtual account generation
PAYSTACK_SECRET_KEY=sk_test_xxx

# Required for member authentication
JWT_SECRET=your-secret-key-here

# Required for SMS notifications (Termii)
TERMII_API_KEY=your-termii-key
TERMII_SENDER_ID=TrustCoop

# Database (Supabase)
SUPABASE_URL=https://xxx.supabase.co
SUPABASE_SERVICE_ROLE_KEY=xxx
\`\`\`

## Contact Support

If issues persist after following these steps:
1. Export browser console logs (right-click > Save as)
2. Export server logs from Vercel dashboard
3. Contact TrustCoop support with both log files
