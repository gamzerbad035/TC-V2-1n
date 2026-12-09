> **2026-10-18 remediation branch:** `fix/auth-security-dashboards` implements the authentication/security fixes, RLS and atomic-repayment migrations, type-check repairs, and dashboard redesign. The original report below is retained as a historical snapshot. Production migrations have **not** been applied. See [the rollout guide](docs/SECURITY-ROLLOUT.md) for verification evidence, compatibility changes, and remaining work.

# Known Issues (listed only, nothing fixed)

Snapshot date: 2026-10-17. Nothing below has been fixed.

**How this was found:** `npx tsc --noEmit` (84 diagnostics), static reading of auth, middleware and API code, comparison of every `.from("...")` table name against the live Supabase schema, route-vs-link checks, and the dev server logs.

**Limits:** no page was clicked through in a browser. The preview logs only show `GET / 200`, so there is no runtime error log to quote. Items marked *likely* are inferred from code, not reproduced.

Severity: **High** = broken or security exposure, **Medium** = wrong behaviour in some paths, **Low** = cleanup or inconsistency.

---

## 1. Security and Data Protection

| # | Sev | Issue | Where |
|---|---|---|---|
| 1.1 | High | RLS is **disabled** on 47 of 48 public tables. Policies exist on many of them, but they have no effect while RLS is off. The anon key can read and write them. The only table with RLS on, `savings_program_enrollments`, has 0 policies. | Supabase; `scripts/disable-rls-all-tables.sql` |
| 1.2 | High | Sensitive columns sit in tables that are therefore exposed: `members.password_hash`, `members.temporary_password`, `organization_admins.password_hash`, `organization_admins.password_reset_token`, `paystack_settings.secret_key`. | `members`, `organization_admins`, `paystack_settings` |
| 1.3 | High | Hardcoded fallback JWT secrets are used when env vars are missing: `"your-secret-key-min-32-chars-long!"`, `"super-admin-secret-key-min-32-chars-long!"`, `"trustcoop-member-secret-key-change-in-production"`, `"mfa-secret-key-change-in-production"`. Anyone who knows them could forge sessions on a deployment missing the variable. | `lib/staff-auth.ts`, `lib/super-admin-auth.ts`, `lib/member-auth.ts`, `lib/supabase/proxy.ts`, `app/api/super_admin/login/route.ts`, `verify-mfa/route.ts` |
| 1.4 | Medium | The JWT secret is resolved differently in different files. Middleware only reads `SUPABASE_JWT_SECRET`; `staff-auth` and `super-admin-auth` read `SUPABASE_JWT_SECRET \|\| JWT_SECRET`; `member-auth` has the same chain. If only one of the two variables is set, staff cookies fail verification in middleware. Both are set in this project today. | `lib/supabase/proxy.ts:6`, `lib/staff-auth.ts:5` |
| 1.5 | Medium | The Supabase JWT secret is reused to sign the app's own staff, member and super-admin tokens. | `lib/*-auth.ts` |
| 1.6 | Medium | `check-expired-trials` cron only checks `CRON_SECRET` if the variable exists. If it is ever unset, the endpoint is open. The other cron route always requires it. | `app/api/cron/check-expired-trials/route.ts:23` |
| 1.7 | Medium | The legacy `lib/member-session.ts` sets the `member_session` cookie with `httpOnly: false` and unsigned JSON. It uses the same cookie name as the secure JWT in `lib/member-auth.ts`, so a write from the legacy path would overwrite the secure cookie. | `lib/member-session.ts:21` |
| 1.8 | Medium | Middleware treats `/api` and the whole `/member` tree as public. Every API route and member page has to do its own auth check; none is enforced centrally. | `lib/supabase/proxy.ts` |
| 1.9 | Low | Service-role (`createAdminClient`) is used widely to bypass RLS; combined with 1.1 there is no database-level backstop if a route forgets to scope by organization. | many `app/api/**` |

---

## 2. Sessions and Login

| # | Sev | Issue | Where |
|---|---|---|---|
| 2.1 | High | *Likely:* three routes import `getMemberSession` from the legacy `lib/member-session.ts`, which `JSON.parse`s the cookie. Login creates the cookie as a JWT from `lib/member-auth.ts`, so parsing fails and these routes see "not logged in": complete-profile, loan apply, loan repay. | `app/api/member/complete-profile/route.ts:3`, `loan/apply/route.ts:2`, `loan/repay/route.ts:2` |
| 2.2 | Medium | Two overlapping login systems for admins: Supabase Auth through `/auth/login` + `/api/auth/resolve-role`, and a custom JWT login at `/auth/super_admin/login`. Staff also have three entry points (`/staff/login`, `/api/staff/login`, `/api/staff/unified-login`). | `app/auth`, `app/api/staff`, `app/api/super_admin` |
| 2.3 | Medium | Duplicate member routes: `/api/member/login` vs `/api/member/auth/login`, and `/api/member/forgot-password` vs `/api/member/auth/forgot-password`. It is unclear which the UI uses. | `app/api/member/` |
| 2.4 | Medium | Cooperative admin pages look up `organization_admins` / `super_admins` with the anon client in some pages and the service-role client in others. If RLS is turned on (see 1.1), pages using the anon client would redirect admins to login. | `app/auth/cooperative/*`, `app/auth/super_admin/*` |
| 2.5 | Low | `lib/auth-session.ts` has no importers and queries a table that does not exist (`trustcoop_admins`). | `lib/auth-session.ts:59,90` |

---

## 3. Code that Fails at Runtime

These are type errors that correspond to real runtime failures.

| # | Sev | Issue | Where |
|---|---|---|---|
| 3.1 | High | `member` is not defined (ReferenceError) when creating a member. | `app/api/cooperative/members/create/route.ts:127,136` |
| 3.2 | High | `.insertMany()` does not exist on a Supabase query builder (TypeError) in loan review. | `app/api/loans/[id]/review/route.ts:87` |
| 3.3 | High | `process-repayment` reads `session.staffId`, but the session field is `staffDbId`, so the value is `undefined` in audit and ownership writes. It also passes `react` and wrong props to `sendEmail` (`dueDate`, `newWalletBalance` are not accepted). | `app/api/staff/process-repayment/[loanId]/route.ts:65-186` |
| 3.4 | High | `supabase.auth.admin.getUser` does not exist (TypeError) in the report export. | `app/api/cooperative/export/report/route.ts:266` |
| 3.5 | High | `.rpc(...).catch(...)` is not valid on the Supabase builder (TypeError) in savings analytics. | `app/api/cooperative/savings-programs/[id]/analytics/route.ts:100` |
| 3.6 | High | Route handler still uses synchronous `params`. In Next.js 16 `params` is a Promise, so `params.slug` is `undefined` and the lookup always misses. | `app/api/public/cooperative/[slug]/route.ts:4` |
| 3.7 | Medium | Both forgot-password routes pass `memberName`, but the email template expects `name`, so the email shows a blank or missing name. | `app/api/member/forgot-password/route.ts:53`, `app/api/member/auth/forgot-password/route.ts:67` |
| 3.8 | Medium | `add-member-form` passes a React state setter where a `(fieldName, value)` callback is expected. Editing a custom field would overwrite the whole state with a string. | `components/cooperative/add-member-form.tsx:192` |
| 3.9 | Medium | `loan-types/page.tsx` passes `loanTypes`, `services`, `organizationId`, but the component does not accept `loanTypes`. | `app/auth/cooperative/loan-types/page.tsx:65` |
| 3.10 | Medium | `wallet/page.tsx` passes `organizationEmail` / `organizationName`, which `WalletActions` does not accept. | `app/auth/cooperative/wallet/page.tsx:137` |
| 3.11 | Medium | `available-savings-programs` reads `program.name`, but the table column is `program_name`, so the name renders empty. Several other fields can be `undefined` and are used without checks. | `components/member/available-savings-programs.tsx:397,495` |
| 3.12 | Medium | `review-application` reads `service_name` on a relation typed as an array, so it can be `undefined`. | `app/api/cooperative/review-application/route.ts:61` |
| 3.13 | Low | Export routes have untyped callback parameters (about 20 `implicit any`). | `app/api/cooperative/export/[type]/route.ts`, `export/report/route.ts` |
| 3.14 | Low | Subscription plan lookups index by an untyped key. | `app/api/cooperative/change-subscription/route.ts:64`, `app/auth/cooperative/subscription/page.tsx:112,115` |
| 3.15 | Low | `Organization` type vs dashboard prop mismatch on `subscription_end_date` (`undefined` vs `null`). | `app/auth/cooperative/page.tsx:102` |
| 3.16 | Low | `loan-types-management` form defaults are typed as the literal `"flat"` / `"active"`, so other values do not type-check. | `components/cooperative/loan-types-management.tsx:90,95` |

---

## 4. Database vs Code Mismatch

### 4.1 Tables the code uses that do not exist in the database
Queries on these fail or return nothing.

| Table | Used in |
|---|---|
| `wallet_transactions` | `app/staff/dashboard/page.tsx:81`, `app/api/member/transactions/route.ts:17` |
| `savings_transactions` | `app/api/member/transactions/route.ts:25` |
| `login_history` | `lib/audit-logger.ts:61`, `app/api/staff/login-history/route.ts:45`, `app/api/staff/export/login-history/route.ts:19` |
| `subscription_usage` | `lib/api/subscription-helpers.ts:114,271,279,287` |
| `subscription_usage_tracking` | `app/api/cooperative/subscription/route.ts:61` |
| `cooperative_transactions` | `app/api/webhooks/paystack/route.ts:74` |
| `trustcoop_admins` | `lib/auth-session.ts` |
| `staff`, `loan_payments`, `loan_products`, `share_purchases`, `shares`, `organization_settings`, `broadcasts` | `app/api/super_admin/organizations/delete/route.ts` (cleanup deletes during organization deletion) |

### 4.2 Functions not found
`increment_savings_program_participants` (used in code) and `get_contribution_trends` (used in analytics) are not defined in `scripts/`. I did not query the database for them, so they may exist only there.

### 4.3 Overlapping or duplicate tables
It is unclear which is the source of truth for each:

- Savings programs: `savings_programs` vs `cooperative_savings_programs`
- Enrollments: `member_savings_enrollments`, `member_program_enrollments`, `savings_program_enrollments`
- Contributions: `savings_contributions` vs `contributions`
- Withdrawals: `withdrawal_requests` vs `savings_withdrawal_requests`
- Activity logs: `system_activity_logs`, `staff_activity_logs`, `super_admin_audit_logs`, `system_logs`
- Legacy: `coopeasy_admins`, `coopeasy_admins_archived`

---

## 5. Pages, Routes and Links

| # | Sev | Issue | Where |
|---|---|---|---|
| 5.1 | Medium | `/pricing` is linked from components but has no page (404). | `app/pricing` missing |
| 5.2 | Medium | `/staff/loan-management` has only `loading.tsx`, no `page.tsx` (404). | `app/staff/loan-management` |
| 5.3 | Low | Middleware lists public routes with no page: `/join`, `/auth/register`, `/cooperative/staff/login`. Admin routes redirect to `/cooperative/staff/login`, which 404s. | `lib/supabase/proxy.ts` |
| 5.4 | Low | Middleware has a whole branch for `/{slug}/(admin\|staff\|loan\|audit\|account\|member)` routes, but the app has no dynamic slug directory. That branch never runs. The `/coopeasy` redirect is also legacy. | `lib/supabase/proxy.ts` |
| 5.5 | Low | Pages that use `useSearchParams` need a Suspense boundary or the deploy build fails (this broke `reset-password` earlier and was fixed). I did not audit the other pages for the same pattern. | `app/**` |

---

## 6. Build and Tooling

| # | Sev | Issue |
|---|---|---|
| 6.1 | High | `typescript.ignoreBuildErrors: true` in `next.config.mjs` hides all 84 type errors above, so deploys pass with broken code. |
| 6.2 | Medium | `@supabase/supabase-js` and `@react-email/render` are pinned to `latest` in `package.json`, so builds are not reproducible. |
| 6.3 | Low | `pnpm` ignored the build script for `sharp` (needs `pnpm approve-builds`). Images are `unoptimized`, so there is no visible effect. |
| 6.4 | Low | There is no `.env.example`; the required variables are only listed in README. |
| 6.5 | Low | Schema is managed by 40 hand-applied SQL scripts, including ones that duplicate or reverse each other (for example `disable-rls-all-tables.sql` vs `016_enable_rls_critical_tables.sql`). There is no applied-migrations record in the repo. |

---

## 7. Hygiene

| # | Sev | Issue |
|---|---|---|
| 7.1 | Low | `[v0]` debug `console.log` calls remain in 99 files (auth, session and email paths included). |
| 7.2 | Low | Hardcoded `https://coovantaos.com.ng` and `info@coovantaos.com.ng` fallbacks in about 20 places. `NEXT_PUBLIC_SITE_URL` is set, but the fallback hides a missing value. |
| 7.3 | Low | Branding is mixed: `coopeasy` (tables, redirect), `CoovantaOS`, `TCSystem`. |
| 7.4 | Low | Several near-duplicate dashboard components: `auditor-dashboard`, `auditor-dashboard-view`, `enhanced-auditor-dashboard`, `loan-officer-dashboard`, `loan-officer-dashboard-view`, `enhanced-loan-officer-dashboard`, and two `generate-account-section` components. |
| 7.5 | Low | `IMPLEMENTATION_SUMMARY.txt` is still in the repo root (not a `.md` file, so it was left in place). |

---

## 8. Dev Server Log Status

The preview log shows a clean start (Next.js 16.0.10, `Ready`) and `GET / 200` only. No runtime errors were logged, but only the home page was loaded, so none of the issues above would have been triggered.

