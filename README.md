# CoovantaOS (TCSystem) - System Architecture

Multi-tenant cooperative management platform. Each cooperative (organization) manages its members, savings programs, loans, wallets and staff. A platform owner (super admin) approves cooperatives and manages subscriptions.

Release changes and local setup for the authentication/dashboard branch are documented in [docs/SECURITY-ROLLOUT.md](docs/SECURITY-ROLLOUT.md). Environment variable names are provided in [.env.example](.env.example).

Known problems are tracked separately in [ISSUES.md](./ISSUES.md). This file describes the system as it exists in the code today.

---

## 1. Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16.0.10 (App Router, Turbopack), React 19.2, TypeScript 5 |
| UI | Tailwind CSS 4, shadcn/ui on Radix primitives, lucide-react, recharts, sonner |
| Forms / validation | react-hook-form, zod, `lib/validation/cooperative-form.ts` |
| Client data | SWR (`hooks/use-plans.ts`, `hooks/use-subscription.ts`) |
| Database | Supabase Postgres (public schema, 48 tables) |
| Auth (Supabase) | `@supabase/ssr` 0.8 and `@supabase/supabase-js` |
| Auth (custom JWT) | `jose` (HS256) for staff, super admin and member sessions; `bcryptjs` for password hashes |
| Payments | Paystack (checkout, virtual accounts, webhooks) |
| Email | Resend (`lib/email.tsx`, `@react-email/render`) |
| SMS / OTP | Termii (`lib/sms.ts`, `app/api/phone/*`) |
| File storage | Vercel Blob (`app/api/upload`) |
| Scheduling | Vercel Cron (`vercel.json`) |
| Hosting | Vercel, project `v0-tcs-ystem` |

---

## 2. Actors and Authentication

There are four actor types and three session mechanisms.

| Actor | Entry point | Session mechanism | Role source |
|---|---|---|---|
| Super admin (platform owner) | `/auth/super_admin/login`, or `/auth/login` | JWT via `lib/super-admin-auth.ts` (optional MFA, `SUPER_ADMIN_MFA_ENABLED`); or Supabase Auth | `super_admins` |
| Cooperative admin | `/auth/login` | Supabase Auth cookies | `organization_admins`, `cooperative_users` |
| Staff (loan officer, auditor, accountant) | `/staff/login` | `staff_session` JWT cookie via `lib/staff-auth.ts` | `cooperative_users` |
| Member | `/member/login`, `/member/signup` | `member_session` httpOnly JWT cookie via `lib/member-auth.ts` | `members` (password hash in table) |

Key pieces:

- **`middleware.ts`** calls `updateSession()` in `lib/supabase/proxy.ts`. It refreshes the Supabase session, enforces subscription status for `/auth/cooperative/*`, and requires a Supabase user for `/auth/cooperative/*` and `/auth/super_admin/*`.
- **`/api/auth/resolve-role`** runs right after Supabase sign-in. It uses the service-role client to find which of `super_admins`, `organization_admins` or `cooperative_users` the user belongs to, and returns the redirect target plus pending/rejected status.
- **Supabase clients** (`lib/supabase/`): `client.ts` (browser), `server.ts` (server anon client and `createAdminClient()` service-role client), `admin.ts`.
- **Permission helpers**: `lib/admin-auth.ts`, `lib/staff-auth.ts` (`hasPermission`), `lib/middleware/super-admin.ts`, `lib/middleware/subscription-check.ts`.
- **Secrets** (environment variable names only): `SUPABASE_JWT_SECRET`, `JWT_SECRET`, `SUPER_ADMIN_JWT_SECRET`, `MFA_SECRET`.

---

## 3. Route Map

### Public
`/` landing, `/contact`, `/privacy`, `/terms`, `/subscription-expired`, `/auth/login`, `/auth/register-org`, `/auth/registration-success`, `/auth/forgot-password`, `/auth/reset-password`.

### Super admin: `/auth/super_admin/*`
`login`, dashboard (`page.tsx`), `approvals`, `organizations`, `subscriptions`, `broadcasts`, `reports`, `settings`, `create-cooperative`.

### Cooperative admin: `/auth/cooperative/*`
`dashboard`, `members` (list, `new`, `[id]`), `applications`, `enrollments`, `loan-types`, `savings-programs`, `savings-requests`, `deposits`, `withdrawal-requests`, `wallet`, `staff`, `staff-monitoring`, `audit-logs`, `reports`, `sms`, `subscription`, `settings`.

### Staff: `/staff/*`
`login`, `dashboard`, `members`, `transactions`, `reports`, `audit`, `loan-control`. Role-specific dashboards are in `components/staff/`.

### Member: `/member/*`
`login`, `signup`, `forgot-password`, `change-password`, `complete-profile`, `dashboard`, `profile`, `wallet` (plus `deposit/verify`), `savings`, `loans`, `finance`, `services` (plus `[serviceId]/apply`), `applications`.

---

## 4. API Surface (`app/api`)

| Group | Purpose |
|---|---|
| `auth/` | `resolve-role`, `lookup-coop` |
| `admin/` | create cooperative, super admins, staff, broadcasts, system settings, Paystack settings |
| `super_admin/` | `login`, `logout`, `verify-mfa`, `approvals` (approve/reject), `organizations` (including delete), `subscriptions` |
| `cooperative/` | members (create, approve), loan-types, loans, review-application, savings-programs, savings-requests, services, wallet, withdrawal-requests, custom-fields, settings, sms, staff, subscription, change-subscription, export, register, verify, forgot/reset-password, paystack-settings |
| `member/` | login/logout/session, signup, profile, complete-profile, change-password, dashboard, wallet, deposit, virtual-account, savings (programs, plans, enrollments, contributions), loan (apply, repay), loans, loan-types, services, applications, transactions, withdrawal-requests |
| `staff/` | login, unified-login, logout, dashboard-stats, loans, members-with-obligations, process-repayment, cooperative-wallet, audit-logs, audit-transactions, login-history, export |
| `loans/[id]` | loan review |
| `subscription/` | `plans`, `verify-payment` |
| `webhooks/paystack` | deposit and virtual-account events (per-cooperative Paystack secret); `webhooks/paystack/subscription` for subscription payments |
| `cron/` | `check-expired-trials`, `process-loan-repayments` |
| `public/cooperative/[slug]` | public cooperative lookup for registration links |
| `phone/`, `banks/`, `upload/`, `send-credentials/` | OTP, bank list and verification, Blob upload and delete, credential emails |

---

## 5. Data Model (Supabase public schema)

| Domain | Tables |
|---|---|
| Tenancy and identity | `organizations`, `organization_admins`, `cooperative_users`, `super_admins`, `members`, `member_pins`, `custom_member_fields` |
| Subscriptions | `subscription_change_history`, `system_settings`; plan definitions live in code (`lib/utils/subscription.ts`: trial, basic, standard, premium; monthly and annual) |
| Wallets and ledger | `member_wallets`, `cooperative_wallets`, `transactions`, `paystack_settings` |
| Loans | `loan_types`, `loans`, `loan_repayment_schedules`, `repayments`, `loan_guarantor_approvals`, `loan_eligibility_rules`, `loan_eligibility_checks`, `loan_status_history`, view `loan_summary_view` |
| Savings | `savings_programs`, `cooperative_savings_programs`, `savings_plans`, `member_savings_enrollments`, `member_program_enrollments`, `savings_program_enrollments`, `savings_contributions`, `contributions`, `savings_contribution_requests`, `savings_funding_requests`, `savings_withdrawal_requests`, `savings_program_transactions`, `savings_interest_calculations`, view `savings_program_analytics` |
| Services and applications | `cooperative_services`, `service_applications`, `withdrawal_requests` |
| Communication | `notifications`, `broadcast_messages` |
| Audit and activity | `system_activity_logs`, `staff_activity_logs`, `super_admin_audit_logs`, `system_logs` |
| Archive / legacy | `coopeasy_admins`, `coopeasy_admins_archived`, `deleted_organizations_archive` |

Schema changes are SQL scripts in `scripts/` (numbered migrations plus ad-hoc fixes), applied by hand.

---

## 6. Core Flows

1. **Cooperative onboarding:** `/auth/register-org` -> `api/cooperative/register` -> organization status `pending` -> super admin approves in `/auth/super_admin/approvals` -> credentials emailed -> trial subscription starts.
2. **Subscription:** trial, then paid plan via Paystack (`api/subscription/verify-payment`, `webhooks/paystack/subscription`). `check-expired-trials` cron moves expired trials; middleware redirects inactive organizations to `/subscription-expired`.
3. **Member lifecycle:** signup or admin-created, admin approval, account number and Paystack virtual account, first-login profile completion and password change, then dashboard.
4. **Wallet:** deposits arrive through the Paystack webhook and update `member_wallets` and `transactions`. Withdrawals go through `withdrawal_requests` and admin approval.
5. **Loans:** member applies (multi-step form, eligibility check) -> guarantor approval -> admin or loan-officer review -> disbursement from cooperative wallet -> repayment schedule -> daily `process-loan-repayments` cron.
6. **Savings:** admin defines programs; members enroll, contribute and request withdrawals; admin approves requests; interest calculations are stored per enrollment.
7. **Audit:** `lib/activity-logger.ts` and `lib/audit-logger.ts` write activity records; auditors read them in `/staff/audit` and `/auth/cooperative/audit-logs`.

---

## 7. Scheduled Jobs (`vercel.json`)

| Path | Schedule (UTC) |
|---|---|
| `/api/cron/check-expired-trials` | `0 1 * * *` |
| `/api/cron/process-loan-repayments` | `0 2 * * *` |

Both expect `Authorization: Bearer $CRON_SECRET`.

---

## 8. Code Layout

```
app/            routes (pages, layouts, api)
components/     ui/ (shadcn), cooperative/, member/, owner/, staff/, org/, subscription/, shared/, auth/
hooks/          use-member-session, use-subscription, use-plans, use-mobile, use-toast
lib/            supabase/, api/, middleware/, utils/, validation/,
                staff-auth, member-auth, member-session (legacy), super-admin-auth, admin-auth,
                auth-session (unused), email, sms, paystack, notification-service,
                activity-logger, audit-logger
scripts/        SQL migrations and fixes, generate-secrets.js
middleware.ts   delegates to lib/supabase/proxy.ts
```

---

## 9. Environment Variables (names only)

- **Supabase:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`
- **Auth:** `JWT_SECRET`, `SUPER_ADMIN_JWT_SECRET`, `MFA_SECRET`, `SUPER_ADMIN_MFA_ENABLED`
- **Payments:** `PAYSTACK_SECRET_KEY`, `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY`
- **Messaging:** `RESEND_API_KEY`, `TERMII_API_KEY`, `TERMII_SENDER_ID` (N-Alert). Configure Termii delivery reports at `https://www.coovantaos.com.ng/api/termii/webhook`. If the signing secret differs from the API key, use `TERMII_WEBHOOK_SECRET` in Production. Never put credentials in the callback URL.
- **Cooperative SMS** requires an active Standard (500 units per Lagos calendar month) or Premium (unlimited monthly units) plan. Only owner-initiated transactional member notices and member-requested profile verification codes use Termii. Administrative notifications remain email-only. A unit counts one message segment per unique number. Clear pre-delivery rejections release units. Timeouts and unconfirmed requests keep their reservations to avoid duplicate charges. Reconcile uncertain sends in Termii before resubmitting. No live dispatch on Vercel preview deployments.
- **Platform:** `NEXT_PUBLIC_SITE_URL`, `CRON_SECRET`, `BLOB_READ_WRITE_TOKEN`

---

## 10. Development

```bash
pnpm install
pnpm dev      # next dev
pnpm build    # next build
```

`next.config.mjs` enforces TypeScript checks. Run `pnpm run typecheck`, `pnpm run test:security`, and `pnpm run build` before merging. The architecture sections above describe the original snapshot; the release guide documents the current authentication and migration changes.

