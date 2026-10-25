# Cooperative registration and approval

Paid registration creates a pending cooperative and continues to Paystack. Server verification records the live payment without granting dashboard access. Super-admins see the paid reference and amount, record their background-check findings, and approve or reject the application. The full subscription term begins at approval. Registration now verifies the administrator email with a six-digit code before creating the account. Codes expire after ten minutes, are browser/email scoped, and allow five attempts. The verified native account is created without sending a confirmation link. The welcome email confirms account creation and the expected 24–48-hour review after payment; approval is still required for login. Trial registrations also require background approval; their seven-day term starts at approval.

The private registration-status page uses a seven-day HttpOnly cookie scoped to the applicant and invoice. Returning applicants can resume the saved checkout or refresh payment verification without registering again. With platform billing in test mode, a verified test registration payment can satisfy the payment step; a platform administrator must still complete background approval before access. Live billing accepts only live payment proof. Rejection preserves verified payment evidence and flags refund review; it does not issue a refund. Existing subscription renewal settlement remains unchanged.

## Release checks

- Set NEXT_PUBLIC_SITE_URL to the actual application origin, including the random port during local development. Paystack callbacks must return to the same origin that issued the registration cookie.
- Confirm Paystack live/test configuration and the existing verified payment webhook configuration in the target environment.
- Exercise registration, email code verification/resend/expiry, checkout return, pending-login denial, paid approval queue, background notes, and approved login in the target browser.
- Exercise checkout cancellation and returning to registration-status. If provider initialization times out before a checkout URL is saved, investigate the saved reference before initiating another payment.
- Production acceptance requires a controlled provider transaction and email-delivery check. Automated tests use provider/email mocks; database smoke checks roll back their fixtures.

The migration is applied independently rather than pushing unrelated migration history. Historical database RLS and GraphQL exposure advisories remain a separate release blocker; this change does not certify the entire database for production.

Thirteen pre-reset Auth identities with no platform, cooperative, staff, or member role were removed. Linked demo/platform accounts were preserved. Future cooperative deletion only removes native identities after checking all role links, and refuses deletion when live paid subscription evidence exists.

## Paystack fee reconciliation

Verification accepts the exact subscription amount or a fee-inclusive total only when Paystack's authenticated server response reports the exact invoice as requested_amount and the entire excess equals its reported fees. Underpayments, unsupported excess, wrong currency, foreign references, mismatched metadata and test/live mismatches are rejected. Settlement receives the invoice principal, preserving catalog pricing. Both the callback and signed webhook share this verifier; repeated settlement remains idempotent.

Registration callbacks now use the origin that served registration/checkout continuation, preserving the private status cookie across production aliases and random local ports. The status page performs up to six automatic checks and offers checkout only after an authoritative unpaid state. Verification outages and payments awaiting reconciliation do not offer another payment.

The reported registration transaction was verified directly against Paystack: test success, requested 84,000,000 kobo, charged 84,200,000 kobo, fees 200,000 kobo. Reconciled using the existing atomic settlement function as a test payment; the cooperative remains pending and no live paid access was granted. No new charge was initiated.

Registration confirmation and approval/decision emails now use private delivery tracking with provider IDs and distinct delivery keys. The approval queue includes a rate-limited resend action, using the saved primary administrator email. Provider acceptance is recorded; inbox delivery is not assumed. See VERIFIED-SUBSCRIPTION-ACTIVATION.md.
