# Visible test wallets

Verified Paystack test checkout deposits now create an isolated credit in test_wallet_entries. The saved intent, cooperative/member ownership, amount, currency, provider identity and test mode must pass the existing verifier. The private record_test_checkout function validates the saved intent again, serializes per cooperative and rejects inconsistent replays. The displayed credit is gross minus Paystack's verified fee.

Cooperative and member wallets show a separate TEST FUNDS balance and recent test deposit history. Live wallets, savings, loan balances, payout capacity and operating transactions are unchanged. Test funds cannot be spent through live withdrawal/transfer routes.

The cooperative wallet rechecks at most five recent unrecorded saved checkout references using its existing authenticated verification route while the configured gateway is in test mode. Only confirmed successful test responses add credits. Previously unpaid requests are not credited; manual verification remains available. Refreshing or replaying a webhook cannot duplicate a credit. No private gateway credentials are fetched into the browser.

The database migration is service-only with RLS enabled. Public and authenticated browser roles cannot read the table or execute the summary/credit functions directly. API/page code supplies the verified tenant/member scope.

Validation covers net credit, duplicate prevention, wrong tenant/amount/provider, member isolation, unchanged live balances and private privileges. Live database smoke verification was rolled back. Existing provider payments are recovered through the application's authenticated verification flow, not by assuming a checkout screenshot is proof of payment. This change implements test checkout deposits; it does not simulate live payouts or all bank-transfer allocation flows.
