# Authentication and dashboard release

This branch fixes the audited authentication paths and replaces the two dashboard overviews. It is a coordinated application/database release, not a claim that the current production site has changed.

## Before deployment

1. Take a Supabase backup. Test this branch against a staging project containing the current schema. Use test payment keys, a controlled email address, and staging storage/SMS credentials.
2. Set `JWT_SECRET` and `SUPER_ADMIN_JWT_SECRET` to independent random values of at least 32 characters. Do not reuse the Supabase JWT signing secret. Existing custom sessions will be invalidated by the new issuer/audience checks, requiring users to log in again.
3. Enable email confirmation for password sign-in in Supabase Auth. Ensure Supabase Auth allows TOTP enrollment and verification. Platform administrators must enroll an authenticator on their next login; native `aal2` is enforced on platform pages/APIs and in platform-wide RLS policies. `SUPER_ADMIN_MFA_ENABLED=false` no longer bypasses MFA. Review the Supabase MFA recovery process before rollout; there are no insecure demo codes or application backdoor recovery codes.
4. Configure `NEXT_PUBLIC_SITE_URL` for each environment. All custom email links use this origin. For Ubuntu with an OS-assigned development port, update this value to the printed origin and restart Next.js before testing email links. Supabase's allowed redirect URLs must also include the relevant origins when using its hosted email flows.
5. Verify the Resend sender domain `trustcoopapp.com` and `notifications@trustcoopapp.com`. Keep credentials server-side. The code tests do not prove that Resend, Termii, Paystack, or Blob are configured correctly or that an actual email arrives.
6. Apply both migrations, in order, **only after the coordinated release is approved**:
   - `20261018105431_auth_verification_and_recovery.sql`
   - `20261018105933_tenant_data_protection_and_atomic_repayments.sql`
7. Deploy this application branch with the migrations. Do not enable the RLS migration while serving the old application: it removes anonymous table access, replaces existing policies, and makes payment credentials and authentication internals server-only.

The migration does not delete existing accounts or require existing members to verify email again. Existing members start with `email_verified=true` for compatibility; new registrations explicitly use `false`. That compatibility value is not historical proof that their email was verified. Existing plaintext temporary passwords are accepted only for the restricted password-change path and removed when changed; new invitations and recovery flows do not store or email temporary passwords.

Database changes were tested in disposable PGlite using a schema snapshot (45 current public tables, constraints and relevant loan/update triggers). Nothing was applied to production. A proposed rollback-only live test was rejected by automatic approval review because broad privilege changes and RLS operations affect the live database even inside a transaction. Do not run `tests/security.sql` against production.

## Ubuntu checkout

```bash
cd ~/projects/trustcoop
git fetch origin
git switch --track origin/fix/auth-security-dashboards
pnpm install --frozen-lockfile
pnpm run typecheck
pnpm run test:security
pnpm run build
pnpm exec next dev --hostname 127.0.0.1 --port 0
```

If the local branch already exists, switch to it and pull with `--ff-only`. Preserve uncommitted local work before switching. Keep `.env.local` out of git. The first migration must exist in the database used for local authentication; otherwise the auth throttling/token RPCs deliberately fail closed.

## Acceptance checks on staging

- Cooperative signup: separate official and administrator emails, confirmation link, resend, expired/used confirmation link, trial versus pending paid approval, correct redirect.
- Member signup: valid registration link and active subscription, duplicate email handling, delivered verification link, resend after delivery failure, unverified/approved/pending combinations.
- Admin-created member: setup email lets the member choose their own password; no generated password or fictitious bank number is displayed.
- Recovery: member's existing password continues working until reset is completed; token expiry/reuse, concurrent reset attempts, previous sessions invalidated, separate cooperative/admin emails, failed delivery. Administrator invitation links use native Supabase recovery.
- Authentication: member email plus optional Cooperative ID, Member ID login, multi-cooperative email ambiguity, staff credentials, staff without an Auth account, inactive accounts, platform authenticator enrollment and repeated login. Check direct API calls before and after MFA.
- Authorization: anonymous API requests, forged/unsigned/wrong-audience cookies, suspended accounts, another cooperative's member/loan/resource IDs, submitted organization mismatch, browser cross-site mutations, access through Supabase's Data API.
- Payments: member and staff wallet repayments, retry after a lost response using the same request ID, overpayment, insufficient funds, failure rollback, correct wallet and loan balances, native loan status triggers. The RPC handles those wallet-repayment paths; other payment/webhook/cron/disbursement paths still require dedicated end-to-end reconciliation testing.
- Dashboard: empty datasets, query failure notice, long names and large balances, mobile layout, navigation, registration-link sharing, and real scoped values. Screenshots in `docs/screenshots` are design fixtures with fictional data and simplified navigation, not production screenshots.

## Verification included

- TypeScript errors repaired and `ignoreBuildErrors` disabled.
- A real Next.js production build using dummy build-time environment values; no live credential use.
- Security tests use actual JWT signing/verifying and a disposable Postgres-compatible database. They exercise unsigned/tampered/wrong-audience cookies, session revocation, MFA gates, anonymous privileged requests, token expiry/reuse, server-only RPC permissions, RLS visibility, tenant checks, throttling, idempotent repayments, and ledger consistency.
- Dashboard fixture renders checked at 1440px and 390px without horizontal overflow.

This does not assert that every item in the historical `ISSUES.md` is fixed. Broad savings-table consolidation, missing legacy usage/login-history tables, other financial workflows, third-party delivery, full browser login with real accounts, and production observability remain separate validation work. Do not declare production launch-ready until the staging acceptance checks above pass.
