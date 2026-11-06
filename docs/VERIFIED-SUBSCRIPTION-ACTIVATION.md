# Verified subscription activation and registration email tracking

The previous existing-account settlement function stopped after recording a successful test payment. As a result, Basic → Standard checkout could be verified while leaving Basic active. Verified subscription payments now apply the same plan rules in the configured testing mode: upgrades/renewals activate immediately, the existing term is preserved, and active-term downgrades are scheduled for its end. Test/live mode stays recorded on each invoice and audit event. No wallet balance or provider charge is created by entitlement settlement.

Previously verified test invoices without applied terms can be reconciled using the original reference/provider identity. Fresh current-plan, status, end-date and capacity checks still apply. An unchanged invoice applies once; duplicate verification cannot add another term. Changed snapshots stay in review instead of silently overwriting current entitlements. No historical invoices are automatically activated by the migration.

Provider verification still requires the saved reference, exact principal or proven fee delta, NGN, matching provider domain/current platform key, cooperative ID, invoice ID and target plan. A client cannot provide a different mode to override the platform key. Checkout callbacks accept reference/trxref; billing reads are explicitly not cached. Older unapplied test subscription invoices expose Verify payment so an owner can reconcile rather than pay again.

Paid registration continues to require platform background approval. The original five-argument review function remains live-only. The application uses an explicit six-argument mode selected from its server billing configuration: in test billing, verified test registration evidence can satisfy payment before an active platform administrator approves; in live billing it requires live proof. Trial approval remains payment-free. The approval page and platform verified-registration count follow the configured mode. Mode is not accepted from request JSON.

## Account emails

Registration completion sends the branded account-created email to the administrator address verified during signup. Approval/rejection resolves the saved active primary administrator; a cooperative with one legacy active owner is supported, while ambiguous ownership fails safely. Subjects, Cooperative IDs and sign-in links are retained, and applicant content is escaped.

These critical emails now share the private `notification_email_deliveries` journal, with distinct event keys, recipient, sending/sent/failed state and provider message ID. Sent means accepted by the email provider, not confirmed inbox delivery. Delivery trouble does not undo registration or background approval. The platform approval queue has Resend registration/decision email actions, scoped to the saved organization, authenticated with platform MFA and limited to three attempts per cooperative per fifteen minutes. Each explicit resend uses a fresh server-generated key and records an activity event; it never repeats the account decision or changes subscription dates. Existing historical raw-email sends cannot be retroactively classified as delivered.

## Release

Apply `20261025163110_verified_subscription_activation.sql` and deploy the accompanying application code. The migration replaces private settlement logic and adds an explicit-mode registration review overload; existing grants remain server-only. It does not rewrite balances, charge a card or automatically reconcile old payments. Provider inbox delivery, real email receipt and signed-in browser acceptance remain deployment checks.

Regression coverage includes recovery/replay, provider/mode mismatch, immediate upgrades, scheduled downgrades, separate background approval, primary/legacy/ambiguous recipients, safe templates, provider failure, persistent duplicate acknowledgements and authorized rate-limited resends.
