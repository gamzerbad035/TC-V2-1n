# Cooperative registration and approval

Paid registration creates a pending cooperative and continues to Paystack. Server verification records the live payment without granting dashboard access. Super-admins see the paid reference and amount, record their background-check findings, and approve or reject the application. The full subscription term begins at approval. Registration now verifies the administrator email with a six-digit code before creating the account. Codes expire after ten minutes, are browser/email scoped, and allow five attempts. The verified native account is created without sending a confirmation link. The welcome email confirms account creation and the expected 24–48-hour review after payment; approval is still required for login. Trial registrations also require background approval; their seven-day term starts at approval.

The private registration-status page uses a seven-day HttpOnly cookie scoped to the applicant and invoice. Returning applicants can resume the saved checkout or refresh payment verification without registering again. Test payments never activate paid access. Rejection preserves verified payment evidence and flags refund review; it does not issue a refund. Existing subscription renewal settlement remains unchanged.

## Release checks

- Set NEXT_PUBLIC_SITE_URL to the actual application origin, including the random port during local development. Paystack callbacks must return to the same origin that issued the registration cookie.
- Confirm Paystack live/test configuration and the existing verified payment webhook configuration in the target environment.
- Exercise registration, email code verification/resend/expiry, checkout return, pending-login denial, paid approval queue, background notes, and approved login in the target browser.
- Exercise checkout cancellation and returning to registration-status. If provider initialization times out before a checkout URL is saved, investigate the saved reference before initiating another payment.
- Production acceptance requires a controlled provider transaction and email-delivery check. Automated tests use provider/email mocks; database smoke checks roll back their fixtures.

The migration is applied independently rather than pushing unrelated migration history. Historical database RLS and GraphQL exposure advisories remain a separate release blocker; this change does not certify the entire database for production.

Thirteen pre-reset Auth identities with no platform, cooperative, staff, or member role were removed. Linked demo/platform accounts were preserved. Future cooperative deletion only removes native identities after checking all role links, and refuses deletion when live paid subscription evidence exists.
