# Super-admin page authorization

See [WireGuard setup for Ubuntu](./ADMIN-WIREGUARD.md) for the optional network restriction, activation checks and recovery.

All nine protected super-admin pages now call `requirePlatformActor`. Middleware and console APIs use the same role/MFA verifier. Access requires a server-validated native Supabase user, confirmed email, an active `super_admins` row for that user, and native AAL2. No browser-supplied role or app-cookie-only fallback grants access.

Previously Communications, Settings, Activity, Reports and Approvals treated role/MFA lookup errors as a missing session and fetched the native user again after authorization. Older pages used separate checks and redirected to the cooperative login. Subscriptions also caught Next.js redirect exceptions inside its data-loading catch.

Authorization now returns the already-verified user for navigation rendering. Role/database or temporary Auth/MFA failures keep access closed and produce a retryable error instead of a login redirect. Middleware returns HTTP 503 with no-store and Retry-After for temporary failures, carrying refreshed cookies onto the response. Page failures show a dedicated retry screen with the correct administrator sign-in link. Missing sessions, inactive/non-admin roles or incomplete MFA still require super-admin sign-in.

The native Supabase session cookie is shared by the cooperative and platform portals on the same origin. Signing in as a different user in another tab replaces that native session; use a separate browser profile/private window when operating both identities concurrently. The system does not silently trust an older administrator cookie after a user switch.

## Validation and limits

- 38 automated test groups pass, including all nine protected route destinations, valid AAL2 access, missing/unconfirmed users, inactive/missing roles, native AAL1 denial, role/Auth outages, and cookie propagation.
- Read-only live schema checks confirmed the role columns exist and no duplicate active super-admin user mappings exist.
- A real signed-in session on the user's Ubuntu localhost is not accessible from this workspace. Tests mock Auth/database responses; they do not establish which temporary failure or session change occurred in that browser. Real-session acceptance: sign in through platform MFA, open Communications and each navigation entry, refresh, and confirm no unintended sign-in redirect. If it persists, capture the failing request status and the server's safe platform-verification error code; never share session cookies, passwords or keys.
