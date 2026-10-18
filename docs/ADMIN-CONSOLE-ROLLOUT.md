# Professional administration and communications

This update is on `fix/auth-security-dashboards` (PR #20). It extends the authentication work; it is not a claim that every historical business workflow has passed a production acceptance test.

## Implemented

| Area                    | Current behaviour                                                                                                                                                                                                                                                                                                                              |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Platform workspace      | Responsive sidebar, grouped navigation, approval queue, cooperative directory, subscriptions, reports, communications, activity and settings.                                                                                                                                                                                                  |
| Cooperative workspace   | Responsive sidebar with page search; membership, finance, management and administration groups; plan upgrade links for restricted tools.                                                                                                                                                                                                       |
| Platform communications | Plain-text service/maintenance/alert notices, preview before publishing, optional dashboard expiry, withdrawal and a history of the latest 100 notices. Notices appear on cooperative administrator dashboards.                                                                                                                                |
| Email broadcasts        | Optional copies to unique registered cooperative contact emails (`notification_email`, otherwise `email`) for active, approved and pending registrations. Publishing queues immutable batches; an administrator explicitly submits each batch, up to 100 recipients at a time. No recipient list is exposed to another recipient.              |
| Email status            | Pending, processing, failed, provider-accepted and review-required states. Provider acceptance is not inbox delivery. An expired or withdrawn notice cannot start a new send request. Already submitted/in-flight email cannot be recalled.                                                                                                    |
| Retry safety            | Atomic publication, unique request IDs, locked batch claims, two-minute leases and stable provider idempotency keys. Uncertain attempts older than 23 hours require provider review instead of automatic resending.                                                                                                                            |
| Member announcements    | Active Standard/Premium monthly or annual subscriptions may publish dashboard notices for their own cooperative. Trial, Basic, expired, cancelled, suspended and invalid subscriptions cannot publish. Existing notices remain until expiry/withdrawal; downgrading does not delete history.                                                   |
| Member delivery         | The authenticated member dashboard API derives the cooperative from the signed session. Only that cooperative's published, unexpired announcements are returned (latest 20).                                                                                                                                                                   |
| Platform settings       | Actual persisted controls for platform/support identity in broadcast emails, email broadcast availability, member announcement availability and a cooperative dashboard service notice. No fake MFA, SSO, AI or monitoring switches.                                                                                                           |
| Administrator accounts  | Existing account management remains available. Platform admins have full platform control; ineffective granular permission switches have been removed. Password generation uses browser cryptography; server password validation matches the application policy. Invitation success is reported honestly.                                      |
| Access and activity     | New platform password failures, password acceptance, MFA failures, completed sign-ins, cooperative admin sign-ins, explicit logouts, account changes, approval/subscription actions, settings and communications actions. Paginated/filterable view with WAT times, IP provenance and device details. No passwords, OTPs or tokens are logged. |
| Platform reports        | Database aggregates across the full dataset: registration/subscription breakdowns, membership, disbursed loan principal, outstanding balances and transaction categories/statuses. No totals calculated from a silently capped REST result.                                                                                                    |
| Cooperative settings    | Session-derived tenant, rejected cross-tenant updates, optional fields can be cleared, zero/false retained, subscription fields cannot be modified through profile settings. Stored Paystack keys stay private; changing test/live mode requires a matching secret key.                                                                        |
| Cron authentication     | Missing `CRON_SECRET` fails closed on both scheduled endpoints, including a forged `Bearer undefined` request.                                                                                                                                                                                                                                 |

IP addresses are request metadata, not proof of identity. Vercel's forwarded header is used on Vercel; self-hosted headers are labelled as reported unless a trusted reverse proxy is explicitly configured. Do not enable `TRUST_PROXY_HEADERS` on an internet-facing server whose clients can set those headers. Historical login records are not reconstructed, and a closed browser does not generate a logout event. Cooperative password failures handled directly by Supabase Auth remain in Supabase Auth logs rather than being claimed as verified console events.

## Database and local update

`20261018120121_professional_admin_communications.sql` was installed on the connected TrustCoop Supabase project. It adds four server-only tables and three server-only functions. It does not apply the pending broad tenant-policy migration. The original authentication verification/recovery migration is also already installed.

```bash
cd ~/projects/trustcoop
git fetch origin
git switch fix/auth-security-dashboards
git pull --ff-only origin fix/auth-security-dashboards
pnpm run typecheck
pnpm run test:security
```

Restart the local development server after updating. Preserve `.env.local` and existing credentials. For a random local port and correct email-link origin:

```bash
TRUSTCOOP_PORT=$(node -e 'const s=require("node:net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')
NEXT_PUBLIC_SITE_URL="http://127.0.0.1:$TRUSTCOOP_PORT" \
pnpm exec next dev --hostname 127.0.0.1 --port "$TRUSTCOOP_PORT"
```

Broadcast email requires the existing `RESEND_API_KEY` and a verified sender domain. Optional `BROADCAST_FROM_EMAIL` overrides `TrustCoop <notifications@trustcoopapp.com>`. The platform/support identity and communication switches are in Platform settings. Integration indicators only confirm that environment variables exist; they are not connectivity tests.

Operational notices use the existing transactional email provider. No marketing subscription or newsletter automation is added. Recipient selection deliberately fails if the contact query is truncated; it never silently sends to only the first REST page. Failed/review-required batches must be checked against the provider account. Campaign payloads and access events contain personal data; retention/deletion policy remains an operational decision, not an unused UI toggle.

## Verification

- TypeScript and production Next.js build.
- Security suites exercise native MFA, session revocation, tenant gates, database row access and repayment atomicity in a local database clone.
- Communications tests cover subscription restrictions, strict input validation, email HTML escaping, tenant/author derivation, publication replay, atomic campaign creation, leased retries, idempotency expiry, server-only privileges, scoped member notices, settings tenant isolation and fail-closed cron authentication.
- Full-dataset reporting is tested with more than 1,000 cooperative rows.
- Browser checks use actual components with fictional API fixtures at 1440px and 390px: platform overview, communications, settings, access/activity, member announcements and the cooperative overview. Mobile navigation search and preview → publish → history are exercised with a mock API.
- Live read-only database checks verify new table RLS, revoked browser-role privileges, service-role access and report function execution.
- No live broadcast, invitation or member notification was sent as part of this update. Live end-to-end login and real-provider delivery need an explicitly chosen test account/recipient.

## Existing feature inventory and release boundaries

The source inventory includes platform registration/approval/subscriptions, cooperative membership/onboarding, member profiles and verification, staff roles, loans and loan products, savings programmes/enrolments, contributions, wallets, deposits, withdrawals, service applications, SMS/email, reports, custom fields and scheduled tasks. Navigation is now consistent across these areas; a new sidebar does not certify each underlying financial operation.

| Existing module                                                 | Review result / release requirement                                                                                                                                                                                                                                                                                               |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Registration, login, email verification, recovery, platform MFA | Previously repaired with signed/revocable app sessions and native Supabase MFA. This update retains those controls and adds console access records.                                                                                                                                                                               |
| Cooperative approval and subscription administration            | Existing workflows retained; authenticated actor recorded for review/activation/deactivation/upgrade/deletion actions. Reconcile approval email delivery and subscription payment confirmation with real test accounts before launch.                                                                                             |
| Members, staff, custom fields, services and applications        | Existing pages retained within the new shell. Complete acceptance tests for each staff role and account status against a staging tenant.                                                                                                                                                                                          |
| Savings, enrolments and contributions                           | Existing workflows retained. Validate contribution ledger totals, payout rules and savings-request approvals on staging data; the dashboard's legacy contribution fetch may still be subject to REST row limits.                                                                                                                  |
| Member wallet loan repayments                                   | Atomic/idempotent RPC and local security tests are in the earlier tenant-protection migration. That migration has not been applied to the live project and must be coordinated with the application release.                                                                                                                      |
| Scheduled repayments                                            | Legacy job references a `due_date` loan field absent from the current schema (`next_payment_due_date` exists) and uses separate financial writes. Do not enable it for automated charging until it uses an audited atomic schedule/repayment implementation and replay protection. Missing-secret access is fixed in this update. |
| Deposits, withdrawals, staff repayments and Paystack webhooks   | Require end-to-end tests for duplicate callbacks, amount/currency/reference matching, partial failures and provider reconciliation. No live money movements were used as tests.                                                                                                                                                   |
| SMS and subscription quotas                                     | Existing standard/premium controls retained. Confirm sender configuration, server-side quota enforcement and provider errors with a chosen test recipient.                                                                                                                                                                        |
| Tenant database policies                                        | Broad RLS/privilege hardening from `20261018105933_tenant_data_protection_and_atomic_repayments.sql` remains a coordinated release prerequisite. The new console tables are already individually protected.                                                                                                                       |
| Financial reporting                                             | New platform reports aggregate actual ledger rows, with explicit status/type breakdowns. They are not bank settlement reconciliation or audited accounting statements.                                                                                                                                                            |
| Deployment                                                      | This branch updates the draft PR/preview; production promotion and full launch acceptance are separate from preparing this change.                                                                                                                                                                                                |

Keep `docs/SECURITY-ROLLOUT.md` alongside this report for the coordinated database/application release sequence.
