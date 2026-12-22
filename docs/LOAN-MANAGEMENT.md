# Loan management

## Cooperative workflow

Open **Finance → Loan management** in the cooperative portal. The owner opens **Lending rules → Set loan terms**. Enter a loan type, the amount range, repayment period, annual interest, calculation method and one-time fee. Check the repayment example. Set the membership period, savings floor, required savings percentage, savings multiple, open loan limit, guarantors, grace period and independent review requirement. Use **Review terms → Open applications** to make the terms available to members.

**Archive** closes a loan type to new applications. Existing loans retain their agreements and schedules. A cooperative with no open rules cannot accept new applications. Archived rules stay under **Archived rules** until the owner reviews and reopens them. Loan forms have no photo field. Manage non-lending requests under **Member services**. Old `/loan-types` links open the register.

 A zero multiple disables that cap. The open loan limit includes approved loans awaiting funding and outstanding loans across loan types. The grace period affects overdue reporting. It does not change any payment date.

1. Check **Applications** and **Guarantors**. Each required guarantor needs an active account at the same cooperative, a member number and a matching phone. Each responds in **My loans**. A declined guarantee blocks approval. Return the application with a reason so the member can apply again.
2. In **Assessment**, compare membership history, savings, existing debt, income and repayment amounts. Record your assessment or use an authorised officer's recommendation. If independent review is enabled, the approving officer must be a different person.
3. Use **Committee** to approve or reject the application under your cooperative’s authority rules. Approval creates a member offer. The cooperative remains responsible for any meeting, vote or quorum its rules require.
4. In **Offers & funding**, wait for member acceptance. The owner records the funding checks and separately confirms the principal before releasing it. Release transfers real funds from the cooperative wallet into the member wallet. The release and both ledger entries are atomic. No external bank transfer is requested.
5. **Repayments** shows paid or due facilities. **Review** highlights unverified records, collection issues and amounts requiring manual attention. **Recovery** includes overdue loans and member requests. Record follow-up notes there. **Restructuring** tracks proposed changes.
6. Use **CSV** to download the filtered register. Open a funded loan for the statement, payment references and activity history. A fully repaid, reconciled loan displays **Cleared**.

## Member workflow

Use **My loans → Apply for a loan** for an estimate and eligibility check. The application is checked again on submission. Each offer retains its original pricing. Decline or accept the offer using your password. The first payment is due one month after funding. Dates use Lagos time and shorter months end on their last day.

After funding, open the dated schedule. Pay manually from your wallet, including partial or early payments. Repayments settle the oldest outstanding instalment first. Early settlement uses the remaining agreed total. There is no automatic recalculation of accrued interest or fee rebate.

Automatic payments start off. Authorising them requires a separate password confirmation for the listed schedule. Only future instalments qualify. A member can revoke authorisation before collection. An unsuccessful attempt requires manual attention. The daily job never catches up missed dates or debits a guarantor.

A repayment review request leaves current obligations in place. An owner can propose a one-to-twelve-month extension of unpaid dates without changing the outstanding amount. Sending a proposal stops automatic payments. A member must accept the dates before they change. A payment cancels an outstanding proposal. Re-enabling automatic payments requires new consent.

## Operating checks

- Keep wallet funding and deductions disabled for test-mode applications. Use the isolated PostgreSQL fixtures in `tests/loan-lifecycle.test.mjs` for rehearsals.
- The daily job uses the database date in Africa/Lagos. It requires the configured cron credential. Never invoke it against production as a deployment test.
- Investigate mismatched schedules through the loan statement and ledger. Do not infer consent from loan approval, a lending rule or a previous payment.
- Before a rollback, preserve the consent records, collection attempts, repayment history and both wallet entries. Avoid reintroducing the legacy collection handler.
