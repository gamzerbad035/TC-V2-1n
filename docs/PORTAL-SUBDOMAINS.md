# Cooperative portal domains

Each approved cooperative uses one domain for all roles:

| Role | Example sign-in | Example workspace |
| --- | --- | --- |
| Cooperative administrator | `https://unity.coovantaos.com.ng/login` | `https://unity.coovantaos.com.ng/` |
| Member | `https://unity.coovantaos.com.ng/member` | `https://unity.coovantaos.com.ng/member/dashboard` |
| Staff | `https://unity.coovantaos.com.ng/staff` | `https://unity.coovantaos.com.ng/staff/dashboard` |

The public website remains `https://www.coovantaos.com.ng`, with the apex redirect maintained. The public site offers `/find-cooperative`: users enter their Cooperative ID and receive links to that cooperative's active portal. It never accepts an account password.

## Registration, approval and existing accounts

Registration requires a 3–40 character lowercase address label, starting with a letter, containing letters, numbers or hyphens, and ending with a letter or number. Reserved system labels and the private console prefix cannot be registered. The profile step checks availability before advancing; the final insert repeats the check and the database enforces uniqueness against concurrent reservations.

A pending cooperative reserves its address, but its portal remains unavailable. Verified subscription payment and background approval remain separate requirements. Domain availability follows the persisted approved/active organization status; no automatic background approval was added.

Existing cooperatives were assigned unique labels from their saved names. Their IDs, existing application slugs, members, staff, balances and subscriptions were retained:

| Cooperative ID | Assigned label | Status at migration |
| --- | --- | --- |
| COOP43794260 | kadict-hub | active |
| COOP45839748 | kaduna-gamers | active |
| COOP90000001 | trustcoop-demo-standard | active |
| COOP90000002 | trustcoop-demo-premium | active |
| COOP82184513 | kabyte-technologies-ltd | pending |

Super Admin can correct a label in the cooperative administration page, with a required reason. The database checks the active platform actor, applies the unique name and writes the actor/reason/before/after history atomically. Previous labels remain reserved to the original cooperative, including after a correction; they cannot be taken by a different cooperative. Old addresses do not redirect to a new tenant. Reservation names remain tombstones if a cooperative is deleted.

## Authorization and sessions

The middleware resolves the actual Host to a saved approved cooperative before serving its portal. Hostnames supplied through `X-Forwarded-Host` are ignored. Unknown, pending, rejected and suspended cooperative portals are denied; lookup outages return a retryable 503.

Clean role paths rewrite to existing Next.js pages and existing role, MFA, tenant, staff-seat and subscription checks run against the logical path. Owner sign-in must match the host's Cooperative ID. Member email and Member ID queries filter by the host organization before issuing a session. Staff sign-in, setup, member signup, recovery and verification are similarly bound. Signed member, staff and owner authorization helpers independently check the host tenant, so the middleware is not the sole boundary. Browser identity discovery may describe a different verified account solely to enforce the existing one-account-per-browser rule; it does not authorize another tenant's data.

Native Supabase and signed portal cookies retain the shared `.coovantaos.com.ng` scope and fresh shared-cookie namespace introduced previously. Sign-out uses matching scope, and the existing twelve-hour absolute lifetime remains enforced. The parent domain and all delegated subdomains must remain trusted first-party applications. No wildcard CORS permission was added.

Production shared owner, member and staff login pages and sign-in APIs are retired. Public and preview Vercel addresses cannot be used to bypass the cooperative host or private administrator host. Localhost still supports the existing development paths and random port command:

```sh
pnpm exec next dev --hostname 127.0.0.1 --port 0
```

## Private platform console

The exact production operator hostname is configured in server-only `SUPER_ADMIN_HOST`. It is randomly generated, is not committed here or embedded in public navigation, and is distinct from registered cooperative labels. Only the exact configured hostname serves the production platform login and APIs; guessed console names and former `/auth/super_admin/login` URLs are denied. Platform access still requires current native identity, an active platform role, the signed platform grant and native MFA. Existing password/MFA rate limits remain in place. Console responses set noindex/nofollow/noarchive and no-referrer headers.

The address is an additional discovery barrier, not a replacement for authentication. Store it in an administrator-controlled bookmark and retain mandatory MFA.

## Invitations, recovery, payments and navigation

New member setup/verification links, staff invitations, cooperative recovery and approval emails use the saved cooperative address. Existing-account wallet and subscription payment callbacks return to that cooperative; registration checkout continues to return to the public registration-status page while the cooperative is pending. After approval, the status page links to the assigned portal. Member signup can derive the registration ID from the verified portal context when no explicit registration query is supplied.

Navigation, active menu state, support chat, sign-in notices and the session-timeout listener use a shared logical pathname, producing the same server/browser route state. Auth pages display the cooperative identity and role-entry links. The existing shared member registration link now remains on the cooperative's own hostname.

Previously sent shared-host staff setup or recovery links may need an explicit resend from the cooperative or platform administration tools. Passwords must not be submitted to retired shared login pages.

## Infrastructure and rollout

Both migrations are applied to Supabase project `fzswbikhdezlydblsqkl`:

- `20261106094725_cooperative_tenant_portals.sql`
- `20261106101636_cooperative_domain_reservations.sql`

Vercel project `prj_HUvzdQA3BrHBy9iDImOZICsYK2Dh` now has verified `*.coovantaos.com.ng`, using its existing Vercel-managed DNS. No email DNS records were changed. Production `NEXT_PUBLIC_SITE_URL` remains `https://www.coovantaos.com.ng`; `SUPER_ADMIN_HOST` is configured server-side. Future cooperative registrations do not require a separate domain attachment.

Deploy this branch to activate the new routing and public forms. The infrastructure/database preparation alone does not replace the currently deployed application. No production deployment was performed while preparing this change.

## Turnstile status

The live widget was inspected without submitting credentials or solving a CAPTCHA. Cloudflare reported **110200: domain not authorised** on the cooperative login host. Fix this in the Cloudflare Turnstile widget's hostname settings by authorizing `coovantaos.com.ng`; Cloudflare documents that a root entry covers its subdomains. Preserve any other still-needed development hosts and do not include a URL scheme, path or wildcard in the hostname field.

The app now distinguishes permanent hostname/key errors from retryable network/timeouts, clears stale tokens, handles script reuse/remount/cleanup and keeps submission disabled until a valid token exists. The server verifies the actual request Host, expected action and successful provider result. Neither verification nor CAPTCHA protection was disabled.

The Cloudflare account required sign-in, so the provider hostname change and a successful live widget check still require account access. No Cloudflare secret was retrieved. Enabling Cloudflare's full-site pre-entry Managed Challenge is separate from fixing this embedded Turnstile widget; nameservers remain on Vercel.

## Validation

173 automated tests passed, including database uniqueness, reserved-name and old-name takeover protection, service-only mutation RPC grants, active-tenant resolution, wrong-tenant member lookup, shared-cookie deletion, SSR/browser logical route agreement, and hostname verification.

An isolated real Next.js server with inert Supabase/provider fixtures passed HTTP checks for all three tenant login forms and identity branding; anonymous owner/member/staff workspace redirects; retired shared and public operator login denial; pending/unknown tenant denial; exact private operator login and indexing headers; wrong-cooperative owner/member attempts; and member recovery RSC output. No real passwords, payments or emails were used in those checks.

TypeScript passed. The production build is checked before publishing the branch. Signed-in browser, live provider callbacks, inbox receipt and successful Turnstile acceptance are not claimed by these isolated checks.

## Public entry-point follow-up

The public desktop/mobile header and footer use “Find your cooperative” instead of separate shared sign-in links. The finder presents member, staff and administrator destinations under the saved approved cooperative hostname. Verified signed-in visitors retain their Account shortcut.

GET/HEAD requests to entry pages on the legacy `cooperative.coovantaos.com.ng` and `member.coovantaos.com.ng` hosts redirect to the public finder. Query strings are discarded; POST requests, APIs, recovery/setup routes and dashboards are not redirected. The old operator host remains unavailable.
