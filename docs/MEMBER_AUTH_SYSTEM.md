# CoopEasy Member Authentication System

## Overview
This document describes the standardized member authentication and routing model for the CoopEasy platform.

## Member Login URL

**Single Global URL:** `/member/login`

All members across all cooperatives log in through this one URL. There are no cooperative slugs in member URLs.

## Login Credentials (Required)

Members must provide **exactly three fields**:

1. **Cooperative ID** - The unique ID of their cooperative (e.g., COOP12345678)
2. **Email** - Their registered email address
3. **Password** - Their account password

## Authentication Flow

### 1. Login Process

\`\`\`
POST /api/member/login
{
  "cooperativeId": "COOP12345678",
  "email": "member@example.com",
  "password": "password123"
}
\`\`\`

The system validates:
- Cooperative ID exists and is active
- Email matches a member in that cooperative
- Password is correct
- Member belongs to the specified cooperative (prevents cross-cooperative access)
- Member account is active and not locked

### 2. Session Management

On successful login:
- Session data is stored in localStorage (not cookies)
- Session includes: memberId, organizationId, cooperativeId, organizationName, email, fullName, expiresAt
- Session expires after 7 days
- Members are redirected to `/member/dashboard`

### 3. Dashboard Access

After login, members access: `/member/dashboard`

The dashboard:
- Reads session from localStorage
- Loads cooperative-specific data using organizationId from session
- Displays cooperative name, logo, and branding
- Shows member-specific data: wallet, loans, applications, services
- All queries are scoped to both memberId AND organizationId

## Security & Isolation

### Role Separation

Three distinct authentication contexts:
1. **Members** - Use `/member/login`
2. **Cooperative Staff** - Use `/{cooperative}/admin|loan|audit|account/login`
3. **CoopEasy Super Admin** - Use `/auth/login`

Sessions do not overlap. Logging out from one role does not affect others.

### Cross-Cooperative Protection

- Members can only access data from their own cooperative
- All database queries include `organization_id` filter
- Cooperative ID is validated on login and stored in session
- Dashboard verifies session organizationId matches data organizationId

### Account Security

- Maximum 5 login attempts before 30-minute lockout
- Temporary passwords require change on first login
- Session expiration after 7 days
- All login attempts logged

## Dashboard Features

Members can view:
- Profile information
- Wallet balance and transactions
- Available loan types and services
- Active and past loan applications
- Repayment schedules
- Contributions history
- Notifications

All content is cooperative-specific, driven by organizationId.

## API Endpoints

### Member Login
`POST /api/member/login`

### Dashboard Data
`GET /api/member/dashboard?memberId={memberDbId}`

### Services
`GET /api/member/services?organizationId={orgId}`

### Applications
`GET /api/member/applications?memberId={memberDbId}`

## Error Handling

Clear error messages for:
- Cooperative not found
- Invalid credentials
- Account locked
- Account inactive
- Cross-cooperative access attempts

Never redirect silently - always return explicit error messages.

## Implementation Notes

- No middleware checks for `/member/*` routes
- Dashboard is a client component reading from localStorage
- All API routes validate session and organizationId
- Session validation happens on the client, not in middleware
- No cookies used for member authentication (avoids timing issues)
