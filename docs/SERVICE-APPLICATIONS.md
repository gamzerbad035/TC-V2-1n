# Cooperative service applications

Members open Cooperative offers → Other services → Apply Now. The application loads their saved name, member ID, phone and address. Only genuinely missing contact fields block submission, with a profile link and Refresh details action. Occupation is optional in account setup; generic services no longer demand occupation, birth date or payout bank details. Dedicated loan applications retain their own lending checks.

Each application requires a purpose (10–2,000 characters), a valid preferred service date from today in Africa/Lagos, and explicit confirmation of the details and requirements. When an offer sets min/max amounts, a positive amount within those limits is required. General service applications do not debit wallets.

Cooperative owners configure up to 10 required questions in Products & services → service editor. Members answer all configured questions. The API checks the questions still match the current configuration, rejects blank/oversized answers and stores the actual question text with each answer. Eligibility and instructions save using the canonical database fields.

Each application preserves contact details and service terms at submission alongside the requested date and confirmation time. Historical applications remain readable without invented answers. Both the member's Applications page and the cooperative's Applications page show the purpose, answers and date. The cooperative review dialog includes those details; rejection requires a reason that is also visible to the member. Review notifications appear in-app.

All identities come from the verified session. Service configuration and final review require the native cooperative owner. Reads/updates include the current cooperative scope and editable fields are explicitly allowed. Removing a service archives it, preserving application history.

A stable per-form request ID and a unique database index prevent replay from creating another application, including auto-approved applications. The existing one-pending-application constraint remains in effect. A fresh submission to an already pending service returns a clear error. Notification failure does not imply funds moved; applications themselves make no financial entries.

## Deployment

Migration `20261024121348_service_application_requirements.sql` adds JSON questions, application snapshots and request IDs. Existing table RLS and server-only writes remain in force. Deploy the accompanying application code after applying this migration. No historical profiles, balances or applications are rewritten.

## Verification

Regression coverage checks optional profile fields, exact missing-field reporting, Lagos date boundaries, invalid calendar dates, required answers/confirmation, stale questions, tenant isolation, owner-only configuration, allowed fields, pending duplicates, submission replay and migration constraints. Signed-in browser acceptance remains a separate deployment check.
