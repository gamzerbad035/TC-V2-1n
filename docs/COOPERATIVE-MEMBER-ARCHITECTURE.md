# Cooperative ↔ member flow review

Reviewed 20 October 2026. This describes the implemented branch and its remaining release limits; it is not a claim that every production workflow has passed live acceptance.

## Responsibilities and paired flows

| Area | Cooperative side | Member side | Handling |
| --- | --- | --- | --- |
| Membership | Approve, reject or suspend a scoped member | Register, verify email, complete profile, sign in | Signed member session is rechecked against membership, organization and auth version. Cooperative access is bound to its ID-login scope. |
| Wallet funding | Configure merchant credentials, generate receiving account, reconcile shared-account receipts | Fund wallet through verified checkout; provide evidence for shared-account allocation | Provider verification precedes credit. Member balances and cooperative spendable money remain separate. No virtual-account balance is invented. |
| Personal savings | Review early-release requests | Create a goal; transfer wallet money into savings; release unlocked savings to wallet | Shared service-only SQL function locks member/wallet/plan, validates money/date/target locks and reservations, writes the ledger atomically and deduplicates retries. |
| Savings programmes | Create/manage canonical `savings_programs`; review contribution/release requests | Discover the same programmes, enrol, contribute from wallet, manage enrolment | Catalogue now uses the same table. Contributions validate tenant, member, programme, enrolment and limits and update wallet/held savings/programme totals/history together. Approved and active member states are supported. |
| Early savings release | Pending → approved/rejected; approved → completed | Submit request; monitor outcome | New requests explicitly target the member wallet. An approved request can override date/target locks. Release credits the wallet in the same transaction as the savings debit and completion record. Pending/approved amounts reserve available savings. Legacy external-payout requests require reconciliation and cannot silently generate a second wallet credit. |
| Loan management | Configure annual rate, amount/duration and eligibility; review applications | Complete a five-step application, follow status, repay funded loans | Both application URLs use the same implementation and tenant-active product. Online quotes support annual flat interest without fees/collateral; unsupported products require an assisted quote. Savings/guarantor requirements are checked. Duplicate pending applications are blocked by database indexes. Approval does not disburse funds. |
| Loan repayment | Receive cooperative-wallet credit and repayment record | Repay an active/disbursed/defaulted loan from wallet | Previously missing RPC is now deployed independently of the broad RLS migration. Member debit, cooperative credit, loan reduction, two ledger entries and replay record commit together. |
| Member services | Publish active offers and approve/reject a pending request | Browse and apply using signed member identity | Both member application URLs share one handler. Cooperative decisions are tenant-scoped pending-state updates and record activity. Approval itself does not move money. |
| Communications | Platform messages to cooperatives; eligible cooperative notices to members | Read published, unexpired notices from their own cooperative | Failed notice fetches are distinguished from empty results. Withdrawn/expired notices are excluded. |
| Activity | Review scoped activity and financial history | Dashboard recent wallet entries and full canonical transaction history | History no longer queries nonexistent legacy wallet/savings transaction tables or a nonexistent savings-plan `name` field. Failed data is reported as unavailable, not a real zero. |

```mermaid
flowchart TD
  A[Member wallet] -->|Deposit| B[Personal savings]
  B -->|Unlocked or approved release| A
  A -->|Contribution| C[Programme savings]
  A -->|Verified repayment| D[Cooperative wallet]
  D -->|Recorded internal credit| A
  E[Transaction ledger] --- A
  E --- B
  E --- C
  E --- D
```

These are account movements, not proof of external bank settlement. In particular, an internal cooperative credit does not automatically mark a loan as disbursed.

## Dashboard and navigation

The redesigned member overview includes available wallet, separate personal/programme savings, outstanding funded loans, actionable profile/application/repayment links, canonical wallet activity, service application tracking, membership details and cooperative notices. Pending/approved loans are not presented as payable balances. Missing sections show an unavailable state.

Navigation now explicitly exposes Overview, Wallet, Savings, Loans, Cooperative offers, Applications and My profile. Desktop navigation and the mobile drawer share the same destinations and active states. The drawer supports keyboard dismissal. Sign-out still requires confirmation. Savings exposes separate personal-goal and cooperative-programme tabs. The Loans page now uses the complete application form rather than the incomplete quick form.

## Release boundaries still requiring work

- **Legacy database security remains a launch blocker.** The Supabase advisor still reports 43 public tables with RLS disabled (23 already have policies that are not enforced), three security-definer views, mutable function search paths and exposed legacy GraphQL surfaces. These findings predate this change. The separate `20261018105933_tenant_data_protection_and_atomic_repayments.sql` broad security rollout remains unapplied and must undergo its own staged review. Do not blindly run `supabase db push`.
- Member bank payouts are **not implemented as verified provider settlements**. The old endpoint debited a wallet without issuing a payout; it now returns 409 and leaves funds untouched. Savings release is explicitly to the member wallet. A verified payout/reservation/reconciliation workflow is required before enabling member bank withdrawals.
- Online applications requiring reducing/compound interest, fees, collateral or a second guarantor need an assisted flow/quote. The API rejects unsupported calculations instead of silently quoting the wrong terms. Existing saved loans are not repriced.
- Approval and funding remain distinct. A verified, loan-linked disbursement workflow is required to automate approved-loan funding. No new automatic loan disbursement was introduced.
- Scheduled savings deductions are not active. New auto-debit settings are disabled/rejected rather than promising automation. Legacy flags and records are retained. The old loan-repayment cron requires repair before enabling scheduled collections.
- A final, signed-in acceptance run is still needed on Ubuntu/Vercel with test accounts for each role and Paystack test transactions/webhook delivery. Automated provider mocks do not establish real provider settlement.

## Migration and verification

Applied the targeted migration `20261020082622_member_cooperative_flow_integrity.sql`. It adds only wallet-release destination metadata, scoped transaction functions, a private replay table and pending-application uniqueness indexes. It does not rewrite historical balances, withdraw announcements, send emails or create provider transfers.

Live read-only checks confirmed all five new financial functions use SECURITY INVOKER, allow only `service_role` execution and reject `anon`/`authenticated` execution. The repayment replay table has RLS enabled. There were no duplicate pending loan/service applications before index creation. No real member financial transaction was used for testing.

Validation: 47 automated groups passed, including conservation, insufficient funds, cross-tenant denial, two-decimal money checks, request replay, reservations, date locks, approved early release, legacy payout protection, programme totals, atomic rollback on ledger failure, standalone repayment and annual-flat loan calculations. TypeScript and production build passed. Actual member components passed browser checks at desktop and mobile widths, including navigation, refresh, sign-out cancellation, empty and unavailable states. Browser account/data fixtures were mocked.
