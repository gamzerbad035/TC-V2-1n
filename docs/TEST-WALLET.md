# Wallet behaviour by gateway mode

The normal Available cooperative balance card and transaction history use the ledger selected by the current server-side Paystack secret key. There is no separate test-wallet box. Test-key deposits credit the available balance in that mode; transfers credit members in the same mode, and withdrawals reserve that balance while Paystack processes the request with the same test key. Failed payouts release reservations once. Live keys select the live balance and live operation path. Switching modes does not convert test deposits into live money.

Balances remain isolated internally. test_wallet_entries holds verified checkout credits; test_wallet_operations holds mode-specific transfers and payout reservations/outcomes. The summary combines them into the regular balance, totals and history. Both are private, service-only tables with RLS enabled. Saved-intent validation, provider verification, unique references, consistent locking and replay checks prevent duplicate or forged credits/debits. Mode is determined on the server, never from client input.

The cooperative wallet rechecks at most five recent unrecorded saved checkout references while the gateway uses test keys. Existing verified deposits therefore populate the normal available balance after recovery. Member wallets show incoming transfers/deposits in the same configured mode. Normal live wallets and payout capacity remain independent.

Test-to-live credential changes are permitted without carrying over test wallet funds. Same-mode merchant rotation remains blocked when a receiving account is linked. Receiving-account details from the old mode are hidden; switching merchant/mode may require Paystack to issue a new bank account and complete its verification requirements.

Scope: checkout deposits, cooperative-to-member wallet transfers, and cooperative bank withdrawals/status reconciliation. This change does not simulate provider outcomes or implement every savings/loan workflow against the mode-specific ledger. Provider calls still require valid credentials and supported bank/account details.
