# Wallet-funded personal savings

The member wallet and savings transfer now use the same active payment ledger. Test gateway deposits and cooperative transfers can fund test savings; live funds continue through the live savings transaction. Test savings never update live wallet or savings balances. Changing gateway mode changes the visible ledger and does not carry money between modes.

Savings movements lock the organization/member/goal, check available funds and withdrawal rules, then write the wallet debit/credit and matching savings movement in one database transaction. Request references prevent duplicate debits and reject altered retries or cross-mode reuse. Savings release requests carry their payment mode; reserved amounts and owner approvals cannot release another mode’s funds.

Member savings lists, savings history, wallet savings totals and withdrawal-request balances use current-mode projections. Historical balances are not copied between ledgers. No funds are manually added by the migration.

# Cooperative tracking and recording

Finance → Member savings lists personal savings goals with member names/IDs, current balances, targets, status and the latest 25 movements per goal. Search runs on the server across member IDs, names and goal names; goal results are paginated in groups of 50. Programme enrolments remain in Savings programmes and their review queue in Savings requests.

An active cooperative owner can record an authorized contribution from a member’s existing wallet. The dialog requires an amount and a recording/authorization reason. The server derives the organization and administrator identity from the verified session. The database rechecks the administrator, member ownership, balance and stable recording reference. It records the actor and reason atomically with the movement. Recordings appear in both the member’s history and the cooperative’s savings activity, with an additional administrator event and action SMS where enabled.

This control is not an arbitrary cash credit. External payments must first be verified and credited to the correct member wallet through the existing payment/receipt process. It cannot create funds or withdraw from a member’s goal on the administrator’s behalf.

Private test movement and administrator record tables use RLS and have no browser grants. Mutation and snapshot functions are service-only. Automated checks cover replay/altered replay, insufficient funds, reservations, release, owner authorization, cross-tenant access, rollback after record failure, mode switching and live-ledger conservation.
