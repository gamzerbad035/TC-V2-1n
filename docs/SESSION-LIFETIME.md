# Member recovery and session lifetime

Member login no longer displays or submits an optional Cooperative ID. Email login remains supported; members whose email belongs to multiple cooperatives should use their unique Member ID.

`/member/forgot-password` posts Member ID and registered email to `/api/member/auth/forgot-password` (the legacy `/api/member/forgot-password` alias shares the handler). Both must match the same member. Cooperative ID alone is rejected. Unknown accounts return the same acknowledgement; provider failures return a retryable error. Existing hashed, expiring, single-use recovery tokens and auth-version revocation remain in place.

All portal grants last 12 hours: member, cooperative owner, staff and super administrator. Cookie lifetime and signed JWT expiry agree. Verification also caps existing longer grants at issued-at plus 12 hours and preserves any earlier expiry. Activity, page navigation and Supabase token refresh do not extend this deadline. Platform server authorization now requires its signed portal grant as well as the current native identity, confirmed email, active platform role and native MFA.

A global dashboard listener reads only the signed expiry from a private no-store endpoint. It uses server time, schedules expiry, and rechecks on focus, visibility and every minute. Expiry signs out the current browser across portals and sends the user to the relevant login with a session-expired notice. Server guards deny expired requests even when JavaScript is suspended or disabled. Network failures retry without falsely claiming expiry. This is an absolute 12-hour lifetime, not 12 hours of inactivity.

Deploy the branch or pull it locally and restart Next.js to use these changes. No database migration or provider configuration change is needed. Existing shorter eight-hour grants expire normally; the next sign-in receives 12 hours. Supabase refresh token storage is separate from these application authorization grants; successful expiry logout revokes the current native session too.
