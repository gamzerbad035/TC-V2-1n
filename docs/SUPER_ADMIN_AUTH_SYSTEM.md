# Super Admin Authentication System

## Overview
Secure authentication system for TrustCoop platform super administrators with multi-factor authentication (MFA) support, comprehensive audit logging, and role-based access control.

---

## Authentication Flow

### 1. Login Process (`/auth/super_admin/login`)

**Step 1: Credentials Verification**
- Super admin enters email and password
- System authenticates against Supabase Auth
- Verifies user exists in `super_admins` table
- Checks account status (`active`, `inactive`, `suspended`)

**Step 2: Multi-Factor Authentication (Optional)**
- If `SUPER_ADMIN_MFA_ENABLED=true`, system requests 6-digit code
- Code verification uses time-based one-time password (TOTP) algorithm
- Session token valid for 10 minutes to complete MFA

**Step 3: Session Creation**
- Creates secure JWT session with 8-hour expiration
- Stores in HTTP-only cookie (`super_admin_session`)
- Uses `sameSite: strict` for enhanced security
- Logs successful login in activity logs

---

## Security Features

### 🔐 Multi-Factor Authentication (MFA)
**Enable MFA:**
\`\`\`env
SUPER_ADMIN_MFA_ENABLED=true
MFA_SECRET=your-secret-key-here
\`\`\`

**How it works:**
1. Admin enters credentials
2. System generates temporary session token (10 minutes)
3. Admin receives/generates 6-digit code
4. System verifies code and creates full session

**Production Setup:**
- Integrate with Twilio Authy, Google Authenticator, or similar
- Current implementation uses time-based codes for demo
- Replace `verifyMFACode()` in `/app/api/super_admin/verify-mfa/route.ts`

### 🛡️ Session Security
**Session Properties:**
- **Duration:** 8 hours (shorter than staff/members)
- **Storage:** HTTP-only cookie (no JavaScript access)
- **SameSite:** Strict (prevents CSRF attacks)
- **Secure:** HTTPS only in production
- **Cookie Name:** `super_admin_session`

**Session Data:**
\`\`\`typescript
{
  superAdminId: string    // Database ID
  userId: string          // Supabase Auth ID
  email: string
  fullName: string
  role: string           // 'super_admin', 'admin', 'support'
  expiresAt: number      // Unix timestamp
}
\`\`\`

### 📋 Comprehensive Audit Logging
All actions are logged to `staff_activity_logs` table:

**Logged Events:**
- ✅ Successful logins
- ❌ Failed login attempts
- 🔒 Unauthorized access attempts
- 🔑 MFA challenges issued
- ✓ MFA verification success
- ❌ Failed MFA attempts
- 🚪 Logout events

**Log Entry Example:**
\`\`\`javascript
{
  user_id: "uuid",
  staff_name: "John Admin",
  staff_email: "john@trustcoopapp.com",
  staff_role: "super_admin",
  action: "Super Admin Login",
  action_category: "authentication",
  details: {
    login_method: "super_admin_portal",
    mfa_enabled: true
  },
  is_platform_level: true,
  created_at: "2024-01-20T10:30:00Z"
}
\`\`\`

---

## API Endpoints

### POST `/api/super_admin/login`
Authenticate super admin and initiate session.

**Request:**
\`\`\`json
{
  "email": "admin@trustcoopapp.com",
  "password": "SecurePassword123!"
}
\`\`\`

**Response (No MFA):**
\`\`\`json
{
  "success": true,
  "requiresMFA": false,
  "superAdmin": {
    "id": "uuid",
    "name": "John Admin",
    "email": "admin@trustcoopapp.com",
    "role": "super_admin"
  }
}
\`\`\`

**Response (MFA Required):**
\`\`\`json
{
  "requiresMFA": true,
  "sessionToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
\`\`\`

**Error Responses:**
- `401`: Invalid credentials
- `403`: Account not active or not a super admin
- `500`: Internal server error

---

### POST `/api/super_admin/verify-mfa`
Verify MFA code and complete authentication.

**Request:**
\`\`\`json
{
  "sessionToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "code": "123456"
}
\`\`\`

**Response:**
\`\`\`json
{
  "success": true,
  "superAdmin": {
    "id": "uuid",
    "name": "John Admin",
    "email": "admin@trustcoopapp.com",
    "role": "super_admin"
  }
}
\`\`\`

**Error Responses:**
- `400`: Missing session token or code
- `401`: Invalid or expired session token / Invalid code
- `404`: Super admin not found
- `500`: Internal server error

---

### POST `/api/super_admin/logout`
Logout super admin and clear session.

**Response:**
\`\`\`json
{
  "success": true,
  "message": "Logged out successfully"
}
\`\`\`

---

## Session Management Functions

### `createSuperAdminSession(data)`
Creates a new super admin session.

\`\`\`typescript
import { createSuperAdminSession } from "@/lib/super-admin-auth"

await createSuperAdminSession({
  superAdminId: "uuid",
  userId: "auth-uuid",
  email: "admin@trustcoopapp.com",
  fullName: "John Admin",
  role: "super_admin"
})
\`\`\`

### `getSuperAdminSession()`
Retrieves current super admin session.

\`\`\`typescript
import { getSuperAdminSession } from "@/lib/super-admin-auth"

const session = await getSuperAdminSession()
if (!session) {
  // User not authenticated
  redirect("/auth/super_admin/login")
}

// Access session data
console.log(session.email, session.role)
\`\`\`

### `clearSuperAdminSession()`
Clears the super admin session.

\`\`\`typescript
import { clearSuperAdminSession } from "@/lib/super-admin-auth"

await clearSuperAdminSession()
\`\`\`

---

## Protecting Routes & API Endpoints

### Server Components (Pages)
\`\`\`typescript
import { redirect } from "next/navigation"
import { getSuperAdminSession } from "@/lib/super-admin-auth"

export default async function SuperAdminPage() {
  const session = await getSuperAdminSession()
  
  if (!session) {
    redirect("/auth/super_admin/login")
  }

  // Page content for authenticated super admin
  return <div>Welcome, {session.fullName}</div>
}
\`\`\`

### API Routes
\`\`\`typescript
import { NextResponse } from "next/server"
import { getSuperAdminSession } from "@/lib/super-admin-auth"

export async function POST(request: Request) {
  const session = await getSuperAdminSession()
  
  if (!session) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 }
    )
  }

  // Protected API logic
  return NextResponse.json({ success: true })
}
\`\`\`

### Using Middleware
\`\`\`typescript
import { requireSuperAdmin } from "@/lib/middleware/super-admin"

export async function POST(request: Request) {
  const authError = await requireSuperAdmin(request)
  if (authError) return authError

  // Protected API logic
  return NextResponse.json({ success: true })
}
\`\`\`

---

## Database Schema

### `super_admins` Table
\`\`\`sql
CREATE TABLE super_admins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  role TEXT DEFAULT 'super_admin' CHECK (role IN ('super_admin', 'admin', 'support')),
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended')),
  permissions JSONB DEFAULT '{
    "manage_cooperatives": true,
    "manage_subscriptions": true,
    "manage_staff": true,
    "view_reports": true,
    "send_broadcasts": true,
    "system_settings": true
  }'::jsonb,
  last_login TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
\`\`\`

**Permissions Structure:**
\`\`\`json
{
  "manage_cooperatives": true,
  "manage_subscriptions": true,
  "manage_staff": true,
  "view_reports": true,
  "send_broadcasts": true,
  "system_settings": true
}
\`\`\`

---

## Adding a New Super Admin

### Step 1: Create Supabase Auth User
1. Go to Supabase Dashboard → Authentication → Users
2. Click "Add User"
3. Enter email and strong password
4. Confirm email automatically
5. Note the generated User ID (UUID)

### Step 2: Add to super_admins Table
\`\`\`sql
-- Insert new super admin
INSERT INTO super_admins (
  user_id, 
  full_name, 
  email, 
  phone,
  role,
  status
) VALUES (
  '00000000-0000-0000-0000-000000000000'::uuid,  -- Replace with actual UUID
  'John Administrator',
  'john@trustcoopapp.com',
  '+2348012345678',
  'super_admin',
  'active'
);
\`\`\`

### Step 3: Verify Setup
\`\`\`sql
-- Verify super admin was created
SELECT 
  sa.full_name,
  sa.email,
  sa.role,
  sa.status,
  u.email as auth_email,
  u.created_at as auth_created
FROM super_admins sa
JOIN auth.users u ON sa.user_id = u.id
WHERE sa.email = 'john@trustcoopapp.com';
\`\`\`

---

## Testing the System

### 1. Test Login (No MFA)
\`\`\`bash
curl -X POST http://localhost:3000/api/super_admin/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@trustcoopapp.com",
    "password": "YourPassword"
  }'
\`\`\`

### 2. Test Login (With MFA)
**Step 1: Login**
\`\`\`bash
curl -X POST http://localhost:3000/api/super_admin/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@trustcoopapp.com",
    "password": "YourPassword"
  }'
\`\`\`

**Step 2: Verify MFA**
\`\`\`bash
curl -X POST http://localhost:3000/api/super_admin/verify-mfa \
  -H "Content-Type: application/json" \
  -d '{
    "sessionToken": "TOKEN_FROM_STEP_1",
    "code": "123456"
  }'
\`\`\`

### 3. Test Logout
\`\`\`bash
curl -X POST http://localhost:3000/api/super_admin/logout \
  -H "Cookie: super_admin_session=YOUR_SESSION_COOKIE"
\`\`\`

---

## Environment Variables

\`\`\`env
# Required
NEXT_PUBLIC_SUPABASE_URL=your-supabase-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
JWT_SECRET=your-jwt-secret-min-32-chars

# Optional - MFA
SUPER_ADMIN_MFA_ENABLED=true
MFA_SECRET=your-mfa-secret-key
\`\`\`

---

## Security Best Practices

### ✅ DO
- Use strong, unique passwords
- Enable MFA in production
- Rotate JWT secrets regularly
- Monitor activity logs for suspicious behavior
- Use HTTPS in production
- Implement rate limiting on login endpoints
- Set up alerts for failed login attempts

### ❌ DON'T
- Share super admin credentials
- Disable MFA in production
- Store passwords in plain text
- Use weak JWT secrets
- Allow unlimited login attempts
- Expose session tokens in logs

---

## Troubleshooting

### Issue: "Unauthorized" error on login
**Solutions:**
1. Verify user exists in `auth.users` table
2. Check user is in `super_admins` table
3. Confirm `user_id` matches between tables
4. Verify account status is `active`

### Issue: Session expires immediately
**Solutions:**
1. Check system time is correct
2. Verify JWT_SECRET is set
3. Check cookie settings in browser
4. Ensure HTTPS in production

### Issue: MFA code always invalid
**Solutions:**
1. Verify MFA_SECRET is set correctly
2. Check system time synchronization
3. Replace demo MFA with production TOTP library
4. Test with multiple codes in 30-second window

---

## UI/UX Features

### Login Page
- Clean, professional design
- Dark theme with navy/red gradient
- Clear error messages
- Password visibility toggle
- Remember me option (future)
- Security notices and warnings

### MFA Screen
- Large, easy-to-read code input
- Clear instructions
- Back to login option
- Auto-focus on code input
- Formatted 6-digit display

### Dashboard
- System statistics overview
- Pending approvals alert
- Recent organizations list
- Quick access navigation
- Logout button with confirmation

---

## Future Enhancements

### Planned Features
1. **Remember Me** - Extended sessions with refresh tokens
2. **Email OTP** - Alternative to authenticator apps
3. **SMS OTP** - Phone-based verification
4. **IP Whitelisting** - Restrict access by IP address
5. **Session Management** - View and revoke active sessions
6. **Login History** - Detailed login history per admin
7. **Password Reset** - Self-service password reset
8. **Rate Limiting** - Prevent brute force attacks

### Integration Opportunities
- Integrate with Twilio for SMS MFA
- Add Google Authenticator / Authy support
- Implement OAuth for SSO
- Add biometric authentication
- Integrate with security monitoring tools

---

## Related Files

**Authentication:**
- `/app/auth/super_admin/login/page.tsx` - Login UI
- `/app/api/super_admin/login/route.ts` - Login API
- `/app/api/super_admin/verify-mfa/route.ts` - MFA verification API
- `/app/api/super_admin/logout/route.ts` - Logout API
- `/lib/super-admin-auth.ts` - Session management utilities
- `/lib/middleware/super-admin.ts` - Route protection middleware

**Dashboard:**
- `/app/auth/super_admin/page.tsx` - Main dashboard
- `/app/auth/super_admin/approvals/page.tsx` - Cooperative approvals
- `/app/auth/super_admin/organizations/page.tsx` - Organization management
- `/app/auth/super_admin/subscriptions/page.tsx` - Subscription management

**Types:**
- `/lib/types.ts` - SuperAdmin interface and types

---

## Support

For issues or questions:
1. Check activity logs for error details
2. Review environment variables
3. Verify database schema
4. Contact platform administrator

---

**Document Version:** 1.0  
**Last Updated:** January 2024  
**Maintained by:** TrustCoop Platform Team
