# Email activity alerts and member confirmation

## Notification policy

Automatic membership, wallet, savings and loan activity alerts now use email. This replaces the previous automatic SMS policy; these alerts no longer call the SMS provider or consume the automatic SMS allowance. Cooperative-created SMS broadcasts and SMS tests remain explicit paid actions under the existing subscription rules. Verification and password setup emails retain their existing delivery flows.

Routine activity respects the cooperative's email alert preference and uses the current member email scoped to the cooperative, or the cooperative's notification email for administrator notices. It is not limited to Standard/Premium. Messages include the action, reference and amount where applicable, without passwords or payment credentials.

Successful sign-in sends a separate security email to the signed-in member, cooperative administrator, staff user or super administrator. It runs only after complete sign-in (including MFA), not password-only verification or failed attempts. Security alerts are independent of routine email preferences. They include Lagos time, reported browser/device and a trusted-proxy IP when available; the application does not invent a location or trust arbitrary local forwarded headers.

`notification_email_deliveries` is private and records the claim, recipient, state and provider message ID. Stable action keys suppress duplicate delivery on retries. Provider acceptance is tracked as sent; it does not prove inbox delivery. Failed or interrupted deliveries are not automatically resent, to avoid duplicates when provider acceptance is ambiguous. This is best-effort action notification, not a transactional outbox: process interruption between action commit and claim can still omit an alert. A delivery failure never reverses the financial action. No historical SMS is replayed as email.

The old `sendActivitySMS` export remains as an internal compatibility alias for the email dispatcher while existing handlers migrate. It sends no SMS.

## Member password confirmation

A fresh current password is required for:

- Personal savings deposit and direct withdrawal, including route aliases.
- Initial programme enrolment contribution and subsequent contributions.
- Personal savings release requests and programme withdrawal requests.
- Creating, updating or reauthorizing an automatic savings schedule.
- Wallet-funded loan repayments, including the legacy alias.

The API verifies the password server-side against the session member in the current cooperative before invoking the financial RPC. It checks current account status, email verification, password setup, account lock and authentication version. Missing/incorrect passwords, unavailable verification and rate limits fail closed. Confirmation attempts are limited to 30 per member per 15 minutes. Passwords are carried only in the individual HTTPS request body, never in query strings, financial RPC arguments, request IDs, delivery records or client storage. The confirmation modal clears its field on submit/cancel; there is no reusable authorization grant.

Scheduled savings continue to run under previously recorded member authorization. Creating/changing the authorization requires a password; pausing deductions does not. Reading balances/history and creating an unfunded savings goal do not require another password. Existing locks, maturity rules, tenant checks and atomic replay protection remain enforced.

## Deployment and verification

Apply `20261024142011_notification_email_delivery.sql` before deploying the application code. The migration only adds private delivery tracking; no balances, existing schedules or account credentials are modified. Deploy frontend and API code together so confirmation prompts and server enforcement align. Existing Resend configuration is reused; no OpenAI key or new email provider is required.

Regression tests cover actual bcrypt verification, each protected API and alias, missing/wrong passwords before financial calls, session changes and throttling, email-only dispatch, duplicate claims, tenant/preference handling, failed provider delivery, escaped HTML, completed-login filtering and private table grants. Signed-in browser and actual inbox delivery acceptance remain deployment checks.
