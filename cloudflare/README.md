# Administrative gateway

Protect all traffic to the Worker, including previews, with Cloudflare Access.
Use one Allow policy that includes approved administrator emails and requires
Gateway for this organization. Keep enrollment independent of that requirement.
Do not allow bypass policies or use a shared WARP IP as a device check.

1. Add the exact Worker hostname from lib/admin-gateway.ts to the existing
   Turnstile widget. Preserve the other hostnames.
2. Generate 32 random bytes as lowercase hex. Store the same value as the
   Worker secret ADMIN_PROXY_KEY and a sensitive Vercel Production environment
   variable. Keep the value out of source control and logs.
3. Deploy admin-worker.mjs and the Vercel application. Leave ADMIN_ACCESS_MODE
   unset during testing. The existing administrative login remains available.
4. From an enrolled device visit /login on the Worker. Confirm Turnstile,
   password, authenticator, dashboard and logout. Verify a fresh request is
   denied when disconnected, including after a previously successful login.
   Check direct ingress returns 404 and public cooperative pages still work.
5. After confirmation, set ADMIN_ACCESS_MODE to required on Vercel Production
   and redeploy. Check the previous URL and APIs are blocked, and repeat
   the connected and disconnected tests. An authorized Vercel operator can
   restore staged access in an emergency by removing this setting and
   redeploying. Keep independent MFA access to the provider dashboards.

The origin verifies a short-lived Worker signature and an Access JWT for the
configured team and application. If the Access application is replaced,
update the audience in lib/cloudflare-admin.ts and rerun the security tests.
