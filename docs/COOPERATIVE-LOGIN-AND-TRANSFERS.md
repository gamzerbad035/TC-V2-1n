# Cooperative login and transaction flow

## What changes

Cooperative administrators sign in at `/auth/login` with Cooperative ID and the primary administrator's existing password. Email remains available for verification and password recovery, but is no longer a cooperative login option. The credential lookup happens on the server and the old public ID-to-email endpoint returns HTTP 410. A signed, eight-hour ID-login grant is bound to the native Supabase user, organization, and session ID; an ordinary email/password Supabase session alone cannot enter cooperative app pages or APIs. Existing sessions must sign in again.

A single active primary administrator is preferred. A legacy organization with exactly one active administrator is supported. Ambiguous ownership is rejected rather than selecting an arbitrary account. Other staff continue to use their individual staff login; do not share the cooperative administrator password.

Settings → Security offers optional TOTP authenticator 2FA. Setup is enabled only after verifying a fresh code. Each subsequent password sign-in requires a fresh challenge. Verified native factors require AAL2 in cooperative middleware and server authorization helpers. Disabling requires a fresh valid code and Supabase's AAL2 unenrollment check. QR images and setup secrets stay in transient browser state. Losing the authenticator requires support-assisted identity verification; this release does not invent recovery codes or an email bypass.

## Receiving account setup

1. In Settings → Payment, save and enable this cooperative's Paystack public and secret keys.
2. In Wallet or Payment settings, choose **Generate receiving account**. Supply the authorized contact's real name, dedicated cooperative email and phone, and confirm consent to send those details to Paystack.
3. The server creates or recovers the Paystack customer and requests a real dedicated virtual account. It stores and displays only an active, assigned NGN account returned by Paystack. The final account name comes from Paystack; it is not fabricated from the cooperative's display name.
4. Test mode uses Paystack's `test-bank` and is labelled prominently. It cannot receive real money or credit real wallet balances. A live account requires Paystack's merchant approval and any customer identity validation required for the business category. Account provisioning fails safely when those requirements are unmet; contact Paystack/support to complete validation. This release does not collect BVNs.
5. In that cooperative's Paystack dashboard, set the webhook to `https://YOUR-PUBLIC-DOMAIN/api/webhooks/paystack/cooperative/ORGANIZATION_UUID`. The exact URL appears under **Connect Paystack bank-transfer notifications**. Use a publicly reachable HTTPS deployment, without a deployment sign-in wall. Localhost cannot receive provider webhooks. `NEXT_PUBLIC_SITE_URL` must point at the intended checkout return origin.

Manual receiving-bank fields have been removed from Settings and its write allowlist. Historical fields and past transactions are preserved. The existing cooperative operating wallet is preserved and connected to the new receiving account; balances are not reset. A receiving DVA accepts incoming payments and is not an outbound payout bank account.

One cooperative Paystack merchant integration must not be reused for multiple cooperative receiving accounts. No platform-key fallback is used for new cooperative accounts or member wallet checkouts. Replacing the merchant key while a receiving account exists is blocked pending a support-led rotation that preserves ownership and webhook verification. Disabling checkout settings does not deactivate a bank account already issued by Paystack; incoming transfers must still be reconciled.

## Where the money goes

| Payment route | Verification and ownership | Wallet credit |
| --- | --- | --- |
| Member starts Paystack checkout from their wallet | Server creates an intent bound to the member, cooperative, amount and reference; callback and organization webhook verify it with the cooperative's key | Member wallet, automatically and once |
| Member transfers to cooperative receiving account | Merchant signature, provider transaction verification, customer code and exact receiving account must match | Unallocated receipt first; administrator matches payment evidence and assigns the receipt to the member wallet |
| Cooperative receives its own operating capital in the shared account | Same bank verification; administrator explicitly confirms operating ownership with an audit note | Cooperative operating balance, once |
| Transfer to a previously issued member DVA | Exact member account and customer mapping, tenant/merchant match and current active provider assignment | That member wallet, once; unmatched historical data requires reconciliation |
| Test checkout or test-account transfer | Test-mode verification only | No change to real spendable balances |

Incoming receipts record gross amount and provider-reported processing fee separately. The credit is **gross minus the actual Paystack fee**; the UI explains this before funding. No additional platform fee is added here. For example, a fictional NGN 10,000 receipt with a provider-reported NGN 150 fee credits NGN 9,850. This is an example, not a quotation of Paystack's prices.

Shared account narrations and screenshots are evidence for review, not an authentication mechanism. An administrator must confirm the member and reference before allocating. Unallocated receipts are not available for withdrawal or transfer. Allocation records the administrator, member or operating destination, timestamp and note. It is atomic and duplicate-safe. It cannot be reassigned through this screen; corrections need a separately audited adjustment workflow rather than editing historical entries. Wallet shows the latest 100 receipts, with status and fee information.

## Member use after deposit

After a member wallet credit appears, the member chooses a savings programme, contribution or loan repayment. The selected service must validate its own terms and write its own ledger operation. A transfer to the receiving account alone does not repay a loan or enrol someone in a programme. Member balances and held savings remain separate from cooperative operating money; do not add them into spendable operating balance.

For outgoing money, reserve funds first, submit a provider payout, and settle only after Paystack confirms the result. Pending/OTP/network-uncertain payouts remain reserved; a confirmed failed payout releases the reservation once. A receiving account does not replace the member's verified external payout destination. The older savings withdrawal external-disbursement screen remains a separate manual-confirmation workflow and must only be marked paid after bank confirmation. Provider balance, settlement timing, payout charges and ledger obligations still need reconciliation.

## Deployment and evidence

Migration `20261019085016_cooperative_receiving_accounts.sql` adds service-only receiving accounts, bank receipts, member checkout intents and atomic receipt/provisioning functions. It does not alter historical balances. It was applied to the linked Supabase project after local SQL tests. Post-migration checks confirmed RLS enabled, no anonymous reads, no authenticated browser writes, service-role writes allowed, and no anonymous function execution.

Verification uses fictional identities and mocked Paystack responses, local PostgreSQL-compatible tests, and actual rendered React components at desktop/mobile sizes. It covers ID-only request payloads, MFA redirects/setup/verified disable, consent gating, account retry recovery, allocation responses, tampered/session-mismatched grants, NGN/mode/fee checks, replay protection, cross-tenant rejection and rollback after a ledger failure. All 25 automated test groups passed, including SQL financial tests and authentication tests. Production build, TypeScript, and unauthenticated HTTP route checks passed. No live customer account was generated, authentication factor enrolled for a real user, email sent, or payment moved by this work.

Before real-money use, complete Paystack live eligibility/customer verification, configure the organization webhook, and perform controlled provider acceptance tests including duplicate delivery, browser closing during checkout, unmatched transfers and payout settlement. The older pending `20261018105933_tenant_data_protection_and_atomic_repayments.sql` security rollout remains a release blocker for the wider application: the current Supabase advisor still reports legacy tables without RLS and security-definer views. New app login gates do not cure direct access to those legacy tables. See [SECURITY-ROLLOUT.md](SECURITY-ROLLOUT.md) and [Supabase RLS remediation](https://supabase.com/docs/guides/database/database-linter?lint=0013_rls_disabled_in_public). Do not describe the entire platform as production-certified on the basis of these new-flow checks.

Official integration references: [Paystack DVA flow](https://paystack.com/docs/payments/dedicated-virtual-accounts/), [DVA API](https://paystack.com/docs/api/dedicated-virtual-account/), [webhook authentication](https://paystack.com/docs/payments/webhooks/), [Supabase TOTP](https://supabase.com/docs/guides/auth/auth-mfa/totp).

Local update:

```bash
cd ~/projects/trustcoop
git switch fix/auth-security-dashboards
git pull --ff-only origin fix/auth-security-dashboards
pnpm install --frozen-lockfile
pnpm exec next dev --hostname 127.0.0.1 --port 0
```

Use the address printed by Next.js, and sign in again with the Cooperative ID. Keep the existing local environment keys. If testing hosted checkout locally, set `NEXT_PUBLIC_SITE_URL` to that printed origin and restart the server; provider bank-transfer notifications still require the public HTTPS deployment.
