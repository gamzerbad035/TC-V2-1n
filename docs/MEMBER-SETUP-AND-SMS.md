# Administrator-created members

Creating a member from the cooperative dashboard immediately approves membership. The server generates an unknown password hash; administrators neither choose nor receive a usable password. The member receives a branded setup email containing their Member ID and a one-hour, single-use link.

The link opens the password setup page. Saving a strong password atomically confirms the email, replaces the password hash and invalidates previous sessions/tokens through the existing authentication version. It does not change membership status. Self-registered members still need cooperative approval.

If delivery fails, the created account is retained and the administrator sees the email failure. The member can request a new verification email with their email and Member ID; approved accounts awaiting setup receive a fresh setup invitation. Never create a duplicate member to retry email.

# Action-linked SMS

Automatic SMS alerts use one action-specific template service and run after the corresponding action succeeds. Covered actions: administrator-created membership; self-registration and cooperative review notice; approval; verified wallet checkout/bank deposits; cooperative-to-member transfers; pending/completed/failed cooperative withdrawals; loan application/decision/repayment; savings deposit/withdrawal; programme enrolment/contribution.

Approval messages do not claim disbursement, and pending payouts do not claim completion. Alerts contain the cooperative name, action, amount when relevant, and an action reference. They never contain a password, setup token, gateway credential or verification code.

Delivery respects active cooperative/subscription status, SMS preferences and Standard/Premium eligibility. Standard permits 500 automatic alert attempts per calendar month in Africa/Lagos; Premium has no automatic alert quota. The existing manually composed SMS workflow is separate from this automatic-alert quota.

`activity_sms_deliveries` is server-only with RLS and browser grants revoked. A unique claim scoped to organization, mode, action, reference and member prevents repeated/parallel verification or action retries from sending duplicate alerts. Delivery failures are stored as `failed`; an interrupted send may remain `sending`. Neither is automatically resent because provider acceptance may be uncertain. Staff/support should investigate before resending. SMS availability never determines whether a financial action succeeds.

This is not a transactional outbox: if the process stops after the business transaction and before its notification claim, the alert may be missing. Existing action retries can recover alerts where those routes permit replay. No past accounts or financial activity are backfilled, and no historical SMS is sent by this migration.

Delivery requires configured Termii credentials and sufficient provider balance. Automated tests use mocked providers; real email inbox and handset delivery need acceptance testing with an authorized test account.

## Resending and tracking account emails

Cooperatives can open Members, use the member’s action menu and select Resend setup / verification email or Send password reset. The Member & payment support search also offers these actions. A support reason is recorded; requests are rate limited and always scoped to the cooperative and the member’s stored email. Setup links are resent for approved accounts still awaiting password/email setup. Already verified members use password reset instead. Sending a link never changes a password or approval status itself.

New invitations and support emails save the provider message ID in the existing private audit log. The resend dialog can check delivery through a server endpoint, which reads the ID from tenant-scoped history rather than trusting a client-supplied provider ID. It returns only status and safe instructions, never the email content, setup token or provider credential. Provider-reported delivery means the receiving mail server accepted the email, not proof of inbox placement. Tracking requires the configured Resend key to permit email retrieval; a send-only key can send successfully while tracking remains unavailable. Older sends without IDs cannot be checked this way; resend to record a new attempt.

Setup emails include both HTML and plain text. The send success message says accepted by the email service; bounced, delayed or rejected mail must not be described as inbox delivery.

## Current notification policy

Automatic activity alerts now use email; the earlier automatic SMS delivery policy above is historical. Manual cooperative SMS broadcasts remain available. See [Notifications and member confirmation](NOTIFICATIONS-AND-MEMBER-CONFIRMATION.md) for delivery tracking, login security emails and password confirmation rules.
