# Subscription payments, activity and member capacity

## Cooperative subscription checkout

The subscription page now uses hosted Paystack checkout. It no longer asks a cooperative to transfer money to a CoovantaOS bank account or wait for manual confirmation. Subscription payments use the platform's server-only `PAYSTACK_SECRET_KEY`; they are separate from each cooperative's Paystack merchant, receiving account, operating wallet and member wallets.

Choosing a plan first creates an immutable, server-owned quote. It uses the published plan catalog in `lib/utils/subscription.ts`, the signed-in cooperative, current subscription snapshot, member count and administrator count. The confirmation displays the actual price, capacity limits, features, timing, and features removed by a downgrade. A quote does not change access or charge a payment.

- **Upgrade:** after verified payment, the selected plan activates immediately. The full advertised plan price buys a full new term, added to the remaining existing term. Remaining time is preserved. This policy gives the upgraded features during the remaining term and does not calculate a prorated discount.
- **Renewal or billing-period change:** payment extends the current unexpired term by the selected plan's catalog duration, or starts a new term immediately if expired. Durations follow the existing catalog: 30 days monthly and 365 days annually.
- **Downgrade during an active term:** after payment, the lower plan is scheduled for the end of the existing term. Current features stay available until then. The prepaid lower-plan term starts at that boundary. The first authorized cooperative request at/after that time atomically applies the due change before access checks; the platform directory also calculates which plan is effective when displaying capacity.
- **Expired subscription:** a verified payment can start the selected eligible plan immediately.
- **Plan too small for current usage:** checkout is blocked before payment. Existing member records are not deleted to fit a plan. Members across all statuses count toward member capacity; distinct active administrator/staff identities count toward administrator capacity.

There is no automatic recurring debit in this release. The cooperative initiates each payment. A previously paid scheduled plan change must be reconciled with support before another plan change, so it cannot be overwritten accidentally.

## Payment integrity and notifications

The server saves each invoice, amount, currency/mode, plan, cooperative, creator and reference before checkout. The return callback and signed platform webhook both verify the payment with Paystack and require an exact saved-invoice match. A callback reference alone is never payment proof. Settlement, subscription dates, history and administrator activity events commit in one transaction. Duplicate notifications return the previous result and do not extend the term again.

The confirmation dialog provides notices about lost features and dates before payment. After payment the page displays an activation or scheduling notice, a persistent payment-history status and any scheduled plan banner. Activity History records completed subscription changes and due downgrade activation. This work does not send subscription emails or charge real accounts during testing.

If membership/administration usage or the subscription changes during checkout, the verified payment is retained as **review required**. Current entitlements are preserved and the interface tells the administrator to contact support and not pay again. After reconciliation, a safe retry can settle that reference. Network uncertainty remains a pending payment with a Verify payment action. Do not create a second payment to resolve a missing callback.

Verified test-mode payments now exercise the same entitlement activation and scheduled downgrade flow while testing. Invoice mode remains recorded; no real money is implied. Verification still requires the saved amount, currency, provider reference, tenant, plan and mode. Switching the platform key to live requires live verification for subsequent payments. See VERIFIED-SUBSCRIPTION-ACTIVATION.md.

The former unauthenticated `/api/subscription/verify-payment` path now delegates to the authenticated, invoice-bound verifier. The old webhook that activated arbitrary organizations and always wrote an annual plan is replaced with mandatory signature and invoice verification. A narrowly scoped database trigger also blocks browser roles from creating or changing subscription terms directly despite legacy table grants. Trusted server registration, billing and platform administration remain permitted.

Configure the platform Paystack webhook to:

```
https://YOUR-PUBLIC-DOMAIN/api/webhooks/paystack/subscription
```

The main `/api/webhooks/paystack` endpoint also dispatches recognized subscription events to the same signature-protected handler. Use a public HTTPS endpoint without deployment protection. `NEXT_PUBLIC_SITE_URL` controls the checkout return origin. Keep platform and cooperative merchant keys separate; subscription checkout does not fall back to a cooperative key.

## Activity History

Cooperative role checks now narrow the lookup to the organization in the verified ID-login grant. A user with role rows in multiple cooperatives cannot cause an ambiguous lookup or select another tenant through a query parameter. Temporary role-query/database failures are distinguished from revoked/missing access and return a retryable failure instead of a misleading role-denied message.

The activity page loads its initial events on the server after authorization, and client cache keys include the cooperative ID. Refresh and CSV export remain authenticated, tenant-scoped and subscription-tier aware. Existing ID-login and MFA requirements remain enforced. If the native session belongs to a different account or the signed ID-login grant has expired, the user must sign in with their Cooperative ID again; the application does not bypass those checks.

## Savings navigation

**Savings programmes** defines products and terms: contribution rules, enrolment availability and programme settings. **Savings requests** is the review queue for member contribution and withdrawal requests under existing programme enrolments. Both pages now explain this distinction. A bank deposit is not automatically a savings contribution or loan repayment.

## Super-admin member visibility

The Cooperative directory shows the full registered member count, subscription member limit and percentage used, plus counts/percentages for active (including approved), pending, suspended, rejected and other member statuses. Administrator account counts are also shown. Usage is computed with database aggregates rather than a client-side row limit. Premium's unlimited capacity has no fabricated denominator or percentage. Counts above a finite limit show an explicit warning. The existing helper that accidentally converted an unlimited limit into 10 members was corrected.

## Deployment and verification

Migration `20261019163155_verified_subscription_checkout.sql` adds service-only subscription invoices, scheduled plan fields, aggregate usage, atomic settlement/due-plan functions and the billing-term protection trigger. It was applied to the linked project after SQL tests. Read-only live checks confirmed invoice RLS, no browser reads/writes, service writes and no anonymous execution of billing/usage functions.

Automated coverage includes exact provider verification, duplicate settlement, time preservation, scheduled activation, stale-payment review, test/live isolation, forced-history rollback, direct browser billing bypass rejection, platform signatures, legacy verifier rejection, plan limits/feature-loss quotes, unlimited capacity and scoped role lookup errors. Browser fixtures exercise quote/cancel/checkout, payment return notices, activity initial data/refresh and capacity/status displays at desktop and mobile sizes. No live payment or customer email was sent.

The broader legacy RLS/security rollout in `SECURITY-ROLLOUT.md` is still a release requirement for the wider application. These billing protections are targeted repairs, not certification of every legacy financial path. Complete controlled live-provider acceptance testing and deploy the matching application code before advertising the new checkout as live.
