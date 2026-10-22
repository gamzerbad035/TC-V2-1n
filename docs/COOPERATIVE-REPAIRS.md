# Cooperative workflow repairs

This update follows the professional admin workspace release on `fix/auth-security-dashboards`. Staff dashboards and staff-role implementation remain the next workstream.

## What changed

| Reported problem | Repair |
| --- | --- |
| Pages load with “Failed to fetch” errors | Fixed the missing payment-settings GET contract, missing loan relations/columns, wrong programme enrolment table/response shapes, unavailable programme analytics dependencies and incompatible member programme response parsing. Products/programmes surface recoverable inline errors instead of silently showing empty data. |
| Public key appears saved but secret disappears | One shared payment configuration component serves the main Payment tab and dedicated settings pages. Stored keys are represented by an explicit status; the replacement field intentionally stays blank. Blank saves retain the stored secret, and test/live mode changes require a matching secret. Secret storage is server-only in the database as well as the API. |
| Wallet says Paystack is unconfigured | All consumers use the same scoped configuration. Checkout is initialized by the server using a saved intent, actual tenant, exact amount, NGN currency and unique reference. There is no platform-key fallback for cooperative payouts. |
| Wallet actions look cramped | Removed nested three-column containers and replaced the actions with accessible Deposit, Withdraw and Transfer buttons/forms. Interrupted checkout requests can be re-verified from the wallet. |
| Member funds are absent from cooperative wallet | Separate oversight cards show member wallet funds, personal savings, programme savings and reserved payouts. These balances are **not** added to the cooperative’s operating balance. The transaction list shows the cooperative wallet’s own ledger. |
| Activity logs are unavailable on low plans | All plans have a basic history. Trial/Basic: 7 days, latest 50 events. Standard: 90 days, latest 250 events, outcome filtering and request/IP details. Premium: 365 days, latest 1,000 events and CSV export. These are query/display windows, not automatic deletion policies. |
| Member dashboard layout/error handling | New balance cards, cooperative notices, profile-completion prompt, wallet activity, loan overview and shortcuts. Data refreshes on focus and every minute. Partial failures remain visible without replacing a healthy session with a login error. |
| Locked features redirect directly to billing | Restricted links open their own feature explanation with upgrade/back buttons. Reports, SMS, cooperative staff management and staff monitoring are gated on the server before their data is fetched. |
| Programmes, loans, contributions | Repaired schema mismatches; archive products/programmes instead of deleting financial history. Loan decisions and histories commit together. Programme enrolment/funding and contribution/withdrawal approval use atomic server-only database functions. Monetary enrolment validates wallet balance, programme availability, limits and capacity. |

## Financial integrity

- New cooperative deposits require a saved server-owned checkout intent, successful provider verification, exact reference/amount/currency and matching tenant/intent metadata. Re-verification is idempotent. New cooperative checkout webhooks are acknowledged separately and cannot fall through to member-email inference.
- Cooperative-to-member transfers lock balances, validate the active member’s tenant, update both wallets and write balanced transfer entries in one transaction. An internal transfer is not counted as a loan disbursement.
- Bank payouts reserve cooperative funds first. Confirmed success completes the withdrawal; confirmed failure refunds once. Pending, OTP-authorisation and uncertain provider outcomes remain reserved and can be checked by reference. A transport error is never treated as a successful bank payout. OTP-required transfers must be authorised in the Paystack dashboard before status verification.
- Contribution approvals update the member wallet, held programme savings, gross contribution total, request status and ledger atomically. Withdrawal releases reduce held savings, not the historical gross contribution total. Lock-in rules are checked on release. Retries do not duplicate debits.
- Existing historical balances are not recalculated. The older application used several savings/enrolment models; legacy enrolment history is retained. Reconcile pre-existing discrepancies against provider settlements and ledger records before relying on historical totals. New canonical programme operations use `member_program_enrollments`; old enrolment history remains readable where applicable.
- No live deposits, withdrawals, transfers or broadcast emails were used as tests.

## Database rollout

Installed on the connected Supabase project:

- `20261018175729_cooperative_wallet_integrity.sql`: server-only payment intents/operation records, eight scoped server functions and missing loan-product configuration columns. No existing wallet balances are changed by the migration.
- `20261018182132_protect_payment_credentials.sql`: RLS and server-role-only privileges on `paystack_settings`. All inspected payment callers use the trusted server client. Browser-facing APIs return only public configuration and stored-key status.

The earlier broad tenant-policy/atomic-member-repayment migration remains a separate coordinated release requirement. This repair does not claim that all legacy database tables are already hardened or that every historical payment flow has passed provider acceptance testing. Keep `SECURITY-ROLLOUT.md` and `ADMIN-CONSOLE-ROLLOUT.md` alongside this report.

## Verification

- TypeScript and production Next.js build.
- 18 security/regression groups, including transfer conservation, tenant rejection, deposit replay/metadata/currency checks, payout reservations/refunds, savings approval replay, forced ledger-failure rollback, initial programme funding replay, safe CSV and subscription windows.
- Desktop (1440px) and phone (390px) browser fixtures use the actual components with fictional data. Member dashboard, wallet, payment settings, basic activity history and upgrade explanation show no horizontal overflow. The stored-secret retention and member-transfer UI flows pass with mock APIs.
- Live read-only metadata verifies RLS/role restrictions on the new tables and payment credentials; no secret values are read for diagnostics.

## Local update

```bash
cd ~/projects/trustcoop
git fetch origin
git switch fix/auth-security-dashboards
git pull --ff-only origin fix/auth-security-dashboards
pnpm run typecheck
pnpm run test:security
```

Restart your development server. Keep `.env.local` and existing credentials. In **Settings → Payment**, the secret field should be blank while the status says **Stored securely**. Only enter a key there to replace it. Enable online payments before starting checkout.

Use Paystack test-mode keys and chosen test accounts for the first end-to-end deposit and payout checks. Confirm checkout return, re-verification, provider rejection, pending/OTP status and completed/failed payout reconciliation before enabling real payouts. New payout requests left in an uncertain state must be checked against Paystack rather than replaced by another withdrawal.
