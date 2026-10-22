# Cooperative staff system

The owner manages access under Staff & responsibilities. Each staff member signs in at /staff/login with the Cooperative ID, their own email, password and authenticator code when enabled. Staff permissions are enforced by server pages and APIs. A staff administrator is an operations administrator, not the cooperative owner.

## Responsibilities

| Role                     | Workspace                                    | Mutations                               |
| ------------------------ | -------------------------------------------- | --------------------------------------- |
| Operations administrator | Members, loans, ledger, reports, activity    | Submit a documented loan recommendation |
| Loan officer             | Members, loan assessment and tracking        | Submit a documented loan recommendation |
| Auditor                  | Members, loans, ledger, reports, activity    | Read only                               |
| Accounts officer         | Members, ledger, reports                     | Read only                               |
| Payment desk             | Member identities, completed member deposits | Read only                               |

Owners retain staff management, payment keys, subscriptions and final loan decisions. Recommendations record the staff identity and notes in the cooperative activity feed without changing a loan status or balance. The owner can open Applications to review the request. Legacy owner approval/rejection aliases call decide_cooperative_loan; approval does not fund a loan. Unsafe legacy disbursement, staff wallet deductions and SMS-reminder shortcuts return an explicit rejection. Verified loan funding and member bank payouts remain separate release work; no new payout implementation is claimed.

## Account lifecycle

Create staff access with a name, email, role and optional contact number. Setup uses native one-time invite/recovery links delivered to the recipient; passwords and setup tokens are not returned to the owner. Existing staff records without a native identity can be repaired through Send setup email. Native identity resolution never enumerates all authentication users or borrows a member password.

The setup landing page makes no authentication changes on GET. The recipient presses Continue securely, verifies the native token and chooses a password. Existing native accounts are told that password changes apply to that email's TrustCoop login. An explicit invitation-delivery failure remains visible and can be retried. Provider delivery and real recipient acceptance still need staging acceptance; no real invitation was sent during testing.

Suspension, reactivation and role changes rotate a server-managed access version. Retiring an already suspended/inactive account retains its row and history, permanently prevents reactivation through the product and frees its seat. Owner identities are protected, including mirrored primary-admin rows. Owners can suspend/retire existing staff after a downgrade. The UI confirms each consequential change.

## Subscription and authentication

Staff access requires an active, unexpired Standard or Premium subscription. Standard has five allocated seats including active owners; Premium has unlimited seats. Suspended/inactive staff retain seats until retired. Reservation rows are initially inactive; capacity is rechecked before activation, and failed reservations are removed. Session validation independently checks current allocation so a race or downgrade cannot grant excess staff access. When an account is over the current plan limit, the earliest allocated records retain access until the owner retires unused records or upgrades. No accounts or balances are silently deleted.

A staff grant expires after eight hours and is bound to a verified native user and native session ID. Every protected request rechecks current role, tenant, native MFA, access version, organization status, subscription and seat allocation. Prior staff cookies must sign in again after this rollout. Transient database/native-auth failures remain errors rather than granting access. Login success/failure, MFA failure, sign-out and owner access changes record cooperative activity events, time and IP-source information. Optional coarse browser location follows the existing sign-in consent flow. Staff can enable/disable their own TOTP in My account & security with native challenges.

## Data and release checks

Staff reads use explicit columns and the current tenant, canonical loans/transactions/admin_access_events, pagination and plan retention. No member credential fields, provider keys, private setup links or arbitrary balance-writing actions are exposed. The payment desk is limited to completed member deposits. CSV compatibility endpoints export a clearly named current page and neutralize spreadsheet formulas. Financial views include both ledger sides for permitted finance roles; linked transfers must not be summed as revenue.

Read-only live checks confirmed all five role constraints, available cooperative_users fields and the existing activity schema. No schema migration, privilege change or live balance mutation is required for this revision. The previously documented broad legacy RLS rollout remains outstanding and must not be applied blindly.

Validation includes the full automated suite, dedicated staff permission/session/tenant/capacity/setup/owner-mutation tests, TypeScript and production builds with inert build credentials. Browser verification remains incomplete: a local Chromium binary was unavailable, its download failed, and the cloud browser could not reach the isolated localhost fixture. No desktop/mobile visual or signed-in end-to-end pass is claimed.

Before launch, use test identities to verify one account per role, setup email receipt/acceptance, login with and without MFA, consent denial, password reset, role change, suspension/reactivation, retirement, over-capacity/downgrade handling, API 403s, real pagination and owner loan recommendation review. Verify on desktop and mobile, including sign-out cancellation and dialog keyboard focus. Do not test with real member funds.
