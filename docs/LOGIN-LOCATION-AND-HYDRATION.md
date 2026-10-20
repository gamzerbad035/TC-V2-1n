# Registration hydration, notice recovery and sign-in security

## Registration link hydration

The registration component previously rendered `https://yourdomain.com` on the server and `window.location.origin` during the first browser render. That caused the exact text mismatch reported on the cooperative overview. Server and first browser render now share the same relative registration URL. A mount effect adds the current browser origin afterward. Copy/share resolves the absolute browser URL, including a randomly assigned local port. No hydration warning is suppressed.

A localhost link works on the local machine. Members on other devices need a deployed, reachable site address; a reusable registration ID does not make a localhost URL publicly reachable.

## Service notices

Read-only live checks confirmed the required announcement/settings columns and the singleton settings row exist. Available Supabase logs did not establish a failing database request for the reported warning. The exact user's network/server failure is therefore not confirmed.

The overview now shares a loader with an authenticated, tenant-bound notices endpoint. The loader preserves whichever notice/settings section succeeds, marks partial failures explicitly, and logs the failed section and safe provider error code. A failed initial load triggers an independent browser retry; the user can retry notices without reloading balances or signing in again. Only a successful response clears the warning. Focus/periodic revalidation keeps the feed current. Failed fetching never masquerades as an empty feed.

## Optional location and IP

Cooperative and platform password forms explain the security logging and request browser geolocation on sign-in submission. Refusal, timeout, unsupported/non-secure contexts or location failure do not prevent password/MFA authentication. The request has an overall eight-second deadline. HTTPS or a browser-recognized secure localhost context is required for geolocation. Browser site permissions control whether a prompt appears again after an earlier decision.

Accepted coordinates are rounded to two decimal places, reported accuracy is no better than 1.5 km, and invalid/out-of-range/stale/future data is rejected. No external IP-geolocation service is contacted. The report is explicitly **browser-reported**, not verified physical presence; a client or VPN can provide misleading information. City names are not guessed. Reports carry only permission status, approximate coordinates, accuracy and capture time.

The optional report is passed through MFA using short-lived per-tab session storage (10 minutes) and cleared after success; storage failure is non-blocking. Server sanitization is authoritative. Location appears in existing service-only `admin_access_events.details`, so no new public table/column or database migration is needed.

IP recording remains separate from geolocation. Request metadata uses the configured proxy headers and labels trusted-proxy versus reported-header sources. A local request can show loopback or no public IP; browser permission cannot reveal a reliable public IP. No spoofed browser location is treated as an IP or authorization claim.

Failed cooperative password attempts now use `actor_kind=cooperative` and the organization resolved from the submitted Cooperative ID, with no authenticated user identity assigned. Unknown IDs remain unscoped cooperative attempts for platform review. Response messages remain generic. The cooperative MFA endpoint verifies native identity, signed ID-login scope and active administrator membership before a fresh native challenge/verify; it records failures and records success only after AAL2. Platform MFA retains its existing active-role/AAL2 checks and now includes the optional report.

Platform Activity shows sign-in location/status beside IP/source. Cooperative Activity History exposes its own sign-in IP/location on every plan, within each plan's existing history window. Basic still omits advanced metadata for other activity; higher-plan filters, history and export remain differentiated. CSV export remains Premium and includes sign-in location JSON with existing formula-safe cell escaping. Historical events are labelled location not recorded rather than backfilled with invented locations.

## Verification

- All 52 automated groups cover location validation/coarsening, role/tenant and MFA gates, failed-attempt attribution, Basic log redaction and notice partial failure/recovery, alongside existing auth/financial regression groups.
- A real React server-render → browser hydrate test used the actual registration and notice components with mock notices/auth data: no recoverable hydration errors, correct absolute copied local URL, a failed notice request followed by a successful retry, coarse consented geolocation, denial and temporary MFA-report storage.
- TypeScript and production build pass. Real account sign-in/MFA acceptance on the user's Ubuntu browser remains required; tests do not assert a real device's physical location or live user credentials.
