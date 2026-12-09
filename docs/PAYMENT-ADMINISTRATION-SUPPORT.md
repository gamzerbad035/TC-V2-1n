# Payment administration and account support

Super-admin: Cooperatives → search by Cooperative ID → Manage profile & payments. The detail page combines the existing profile-correction flow with gateway setup and receiving-account status. Use the cooperative's dedicated merchant credentials, enter the customer/support reason, confirm authorization when appropriate, and save. A blank secret preserves the saved secret. Provider credentials are checked before saving. Linked receiving accounts prevent merchant changes that would interrupt reconciliation.

Managed gateway credentials stay in the existing server-only paystack_settings table. Cooperative settings return connection status and an empty public-key field, never the secret, and refuse cooperative edits to managed connections. Member wallet deposits use an enabled flag and server-created checkout rather than exposing managed gateway credentials. This does not automatically share CoovantaOS's subscription merchant across cooperatives; each receiving integration remains uniquely bound to its cooperative.

Self-registration includes receiving-account authorization. After account creation a server-side task checks the registered cooperative contact and gateway, then calls the existing provider-verified, leased account-generation flow. Saving a gateway (cooperative or platform) retries setup. Existing cooperatives can authorize setup and generate/recover using saved details from Wallet, without retyping them. No account number is fabricated.

Statuses: authorization_required, waiting_gateway, profile_required, pending, active, needs_review. A missing gateway or required Paystack KYC/merchant approval prevents immediate issuance. Only an active NGN account returned by Paystack is displayed as a receiving account. Retries reuse saved customer/account ownership checks. Registration succeeds independently of a temporary provider outage.

Super-admin Account support searches cooperatives, members and payment references. Cooperative Account support is restricted to the signed-in cooperative. Existing member-list ID/name/email/phone search remains available. Payment results include subscription invoices (platform only), cooperative wallet operations, bank receipts and member transactions. Results are bounded; refine searches for specific references. The support page does not mark payments paid, refund or move funds.

Password-reset support requires a target and customer-request reason, applies rate limits, records the actor and target, and sends recovery instructions only to the saved account email. It never displays a password, recovery token or reset URL to the operator and never changes passwords directly. Cooperative administrators can target only their own members; super-admins can also send the primary cooperative owner's native recovery email.

Validation uses mocked provider and email calls and a local PostgreSQL-compatible fixture. Real bank-account issuance remains dependent on the connected merchant's Paystack eligibility and requires target-environment acceptance. No real transfers, charges or support emails were sent during tests.

## Receiving-account recovery

Managed gateway settings use the same server-side generation flow as cooperative-managed settings. Explicit missing-customer responses (400/404 only with a missing-resource code or precise missing-customer message) allow customer creation. Authentication, malformed-success, rate-limit and network errors stop setup.

An earlier payment checkout may have created a provider customer without receiving-account ownership metadata. The generation flow may authorize that existing customer only when the registered contact email matches, no provider receiving accounts are attached, no member customer mapping exists, and no other cooperative maps that customer. It rejects conflicting organization/member metadata and verifies that the provider update returns the same customer identity with the intended ownership metadata. Metadata is never blindly overwritten.

Provider account lists must be valid and belong to the expected customer. Recovering an already-created account takes precedence over creating another. Account details are still provider-issued and validated; the application never invents an account number. Active account/key ownership protections remain in force.

Setup failures return safe explanations to the cooperative and platform configuration page and emit a stage/status diagnostic without credentials or customer details. A configured gateway alone does not prove the provider has enabled virtual-account issuance. After deploying a recovery fix, use Generate receiving account or the platform Retry setup control to attempt/recover issuance. Acceptance testing with the actual merchant remains necessary.
