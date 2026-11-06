# Programme wallet consistency

Programme enrolments, contributions and reviewed releases use the same current wallet ledger as personal savings. Existing programme rows remain in the live ledger. New test-mode rows are explicitly marked and funded from the private test programme journal; no live wallet is modified by test transactions. All member/cooperative programme queries, capacity counts, contribution statistics, member profiles and dashboard totals select the current mode. Changing keys does not carry funds or enrolments into the other mode.

Joining debits the initial contribution atomically with enrolment creation. Repeating an enrolment request returns the existing enrolment without another debit. Additional contributions have stable references; altered retries, insufficient funds, inactive membership, cross-tenant ownership and invalid programme dates/limits are rejected. Programme withdrawals reserve a pending request and require cooperative review, with lock-in/maturity rules enforced before wallet release. Replayed approvals do not credit twice.

# Member-authorized automatic savings

Members open Savings → Personal goals or My enrolments → Auto-debit settings. They choose an amount, daily/weekly/monthly frequency, start date and optional end date, then explicitly authorize wallet deductions. They can pause at any time or authorize revised terms. Existing legacy auto-debit flags are not activated by this migration.

For cooperative programmes, the cooperative must first enable Allow automatic contributions and choose a supported frequency (daily, weekly, monthly or flexible). Member authorizations remain necessary. Owners can set enrolment opening/closing dates and maturity dates, with date order validation. Date inputs are interpreted in Africa/Lagos; enrolment closing dates include the whole selected day. Personal withdrawal locks use the same financial calendar.

Cooperatives view member authorizations, dates and outcomes under Finance → Member savings → Automatic savings. The view is read-only; owners cannot create a member's authorization there.

# Date and debit rules

- All schedule dates use Africa/Lagos.
- Monthly schedules preserve their calendar anchor: 31 January → February's last day → 31 March. Editing preserves the original start date unless the member chooses a future restart date.
- One deduction per authorized schedule per processing day. Duplicate calls or edits after a successful run cannot create another deduction that day.
- Late jobs perform at most one instalment; they do not collect missed instalments in a lump sum. The next due date advances past the processing date.
- The final deduction is capped at the remaining target. A reached target, end date or maturity stops deductions.
- Insufficient funds are skipped without overdraft and recorded in the member's notifications and recent scheduled-payment history.
- A payment-mode change pauses the schedule. A new authorization is required in the selected mode.
- Paused/inactive accounts or programmes cannot be charged.

Each attempt has a unique schedule/date/version reference. Its financial movement, result, next due date and in-app notification commit together. A worker crash rolls the transaction back, allowing safe retry. SMS is sent only after committed successful deductions, under the existing subscription/preferences/quota controls. Failed or ambiguous SMS does not undo savings.

# Deployment and operation

`vercel.json` adds `/api/cron/process-savings` at `0 3 * * *` (daily, around 04:00 Africa/Lagos). Vercel may invoke Hobby jobs anywhere within the scheduled hour; this is date-based processing, not an exact-time guarantee. The endpoint requires `Authorization: Bearer <CRON_SECRET>` and fails closed if the secret is absent. Production/preview/development already had a CRON_SECRET entry when checked; its value was not read or changed.

Deploy the latest application to activate the route and cron configuration. Vercel Cron runs against production; running `next dev` alone does not run a local scheduler. Local testing requires an authenticated call to the endpoint on the chosen local port. Do not expose the cron secret in screenshots, repository files or URLs.

Each invocation scans up to 1,000 due schedules in batches of 100. Larger backlogs require another authenticated invocation; retries are safe. Production operators should monitor cron failures/backlogs rather than assume the provider retries automatically. The database migration creates no authorizations and sends no historical notifications.

Private journal, schedule, attempt and consent-event tables have RLS and no browser grants. Only server code can call the funding and worker functions. New consent/pause events are retained separately from editable schedule state.

# Verification

Tests cover funded test-mode enrolment/contribution/release, unchanged live funds, replay/altered retry, cross-tenant ownership, explicit consent, schedule pause, insufficient-funds skips, target clamping, mode changes, daily/weekly/monthly dates, leap-year/month-end anchors, rollback after notification failure, cron authorization, and date-window validation. A real member's programme transfer was also verified inside a rolled-back test-mode transaction; no persistent transfer or authorization was created by that check.

## Password authorization and email notices

Members now confirm their current password when authorizing or changing an automatic savings schedule. Scheduled deductions continue under that recorded authorization; pausing a schedule does not require a password. Committed contribution notices use email rather than SMS. See [Notifications and member confirmation](NOTIFICATIONS-AND-MEMBER-CONFIRMATION.md).
