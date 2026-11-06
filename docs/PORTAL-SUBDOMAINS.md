# TrustCoop portal domains

The public website remains `https://www.trustcoopapp.com`; Vercel already redirects the apex `trustcoopapp.com` there. The same Next.js project serves all three portals:

| Portal | Sign in | Dashboard |
| --- | --- | --- |
| Members | https://member.trustcoopapp.com/login | https://member.trustcoopapp.com/dashboard |
| Cooperatives | https://cooperative.trustcoopapp.com/login | https://cooperative.trustcoopapp.com/ |
| Super administrators | https://admin.trustcoopapp.com/login | https://admin.trustcoopapp.com/ |

Staff remain on the public website's `/staff` paths in this change. APIs stay at `/api/...` on the requesting host. Payment webhooks, cron, static assets, and the email-confirmation route are not redirected into a portal.

## Routing and access

`lib/portal-domains.ts` defines an exact hostname allowlist. Unknown subdomains, Vercel previews and localhost keep existing path routing. Hostnames supplied through `X-Forwarded-Host` do not choose portal routes or cookie scope.

The middleware sends old browser links such as `/member/login`, `/auth/cooperative/subscription` and `/auth/super_admin` to the correct subdomain, preserving the full query string. Redirects use 307 during rollout. It internally rewrites clean portal routes to the existing pages only after running the existing authentication, role, MFA, tenant and subscription checks against the logical application path. API and mutation requests are not redirected across origins. Next's internal bind hostname and port are never used for canonical portal redirects.

The server passes the request hostname to a client context. Navigation, active menu state, session timeout, feedback and live-support detection use a common logical pathname on both SSR and hydration. Navigation links use clean addresses; auth-page Home links return to the public website. Shared membership links point to `member.trustcoopapp.com/signup?reg_id=...` on the production hosts. Other existing email and payment URLs remain compatible through the redirects.

## Shared sessions

The verified portal grants use HttpOnly, Secure cookies at `.trustcoopapp.com`, retaining their twelve-hour absolute lifetime. Supabase's browser, server and refresh-proxy clients use identical parent-domain cookie options. The shared native cookie name is `trustcoop-shared-auth`; app grant names gain `_shared` on the exact production hosts. A fresh namespace avoids old host-only cookies shadowing shared credentials. Users need to sign in again once after deployment. Localhost and preview cookie names and scope are unchanged.

The shared browser identity preserves the existing rule that a member, staff user, cooperative owner or platform administrator must sign out before signing in to another role. Sign-out revokes the current native session and expires the shared portal cookies with the same parent domain and path used when setting them. Shared cookies require all subdomains under this parent domain to remain trusted, first-party applications.

Cross-origin browser mutations remain rejected even between these trusted subdomains. Each portal calls its own same-origin APIs; no wildcard CORS permission was added.

## Domain configuration recorded 6 November 2026

- Attached `member.trustcoopapp.com`, `cooperative.trustcoopapp.com`, and `admin.trustcoopapp.com` to Vercel project `prj_HUvzdQA3BrHBy9iDImOZICsYK2Dh`.
- Vercel reports all three verified and DNS configuration correct. Existing wildcard DNS covers them, so no unrelated DNS records were edited.
- Production `NEXT_PUBLIC_SITE_URL` is now `https://www.trustcoopapp.com`. The pre-existing value remains scoped to development and preview; no credential values were read or changed.
- The domain's authoritative nameservers remain `ns1.vercel-dns.com` and `ns2.vercel-dns.com`. Cloudflare's pre-site Managed Challenge is not enabled by this change. Moving DNS to Cloudflare is a separate step that must preserve all MX, SPF, DKIM, DMARC and application records.

Merge/deploy the routing code before expecting the new subdomains to display their respective portals. Attaching a domain alone does not change the currently deployed application's routing. No production deployment was triggered here.

If Supabase-generated redirect links are used directly, include the exact portal callback URLs in Supabase's redirect allowlist. Existing TrustCoop recovery and verification flows use the application confirmation handler and server-side token verification. Ensure the configured Cloudflare Turnstile widget permits the production hostnames before signed-in acceptance testing; do not disable server-side verification to work around a hostname rejection.

## Validation

169 tests passed, including new cases for route mapping, unknown/preview hosts, same-origin API handling, query preservation, cookie naming/scope/deletion, refreshed-cookie preservation, internal-address redirects, and matching SSR/browser navigation output. TypeScript and the Next.js production build passed.

An isolated Next.js server with inert provider fixtures returned 200 for all three portal login pages, member recovery and an RSC request. All three protected dashboard entry points redirected anonymous requests to their canonical portal login. The old public member-login URL preserved its query during canonical redirect; a cross-subdomain sign-out POST was rejected with 403. No real accounts, payments or emails were used.

Interactive browser launch was blocked by this workspace's Unix-socket restriction. No visual, signed-in browser, live Paystack callback or actual inbox-delivery acceptance is claimed.
