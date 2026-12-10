# Business Operations development preview

## Runtime and access

The Next.js App Router serves the cooperative consoles, API handlers and the new business workspace. Supabase Postgres stores business records alongside the existing organisation and identity tables. The owner console already verifies the Supabase user, MFA where enabled, the signed organisation scope, account status and tenant host. Business pages and actions reuse that verification. Business Operations also requires an active organisation owner and an unexpired business entitlement. The existing cooperative wallet, savings and loan ledgers remain independent.

## Preview setup

1. Prepare an isolated Supabase staging branch with the existing cooperative schema, authentication and prior migrations. Configure a Vercel preview to use this branch and the project's existing authentication and tenant host variables.
2. Apply the timestamped business migrations from 20261210120000 onwards in order. Run tests/business-operations.sql in staging. Its fixture rolls back on completion.
3. Provision a business_entitlements row for the test organisation with its organisation ID, plan and access expiry. Plans are configured in business_plans. Granting trial access is an explicit staging operation. Billing activation from verified Paystack payments is pending.
4. Sign in on the organisation's tenant portal as its active owner. Open Business Operations from the cooperative dashboard. Save the business profile, add a branch and enter catalogue items. Receive a priced purchase order for stock with a known cost, or record a physical adjustment with a reason.
5. Exercise checkout and compare the receipt, movements, financial report and refund records. Run pnpm run typecheck, pnpm run test:security and pnpm run build before releasing. The default build fetches Google Fonts. Business Operations introduces no additional environment variables.

## Implemented routes and persistence

| Entry point | Behaviour |
| --- | --- |
| /business | Profile and branch setup, catalogue entry, stock adjustments, owner register, manual split payments and recent receipts |
| /business/operations | Customer and supplier contacts, single-product purchase orders, partial receipts, operating expenses and offline conflict list |
| /business/receipts/[id] | Tenant-scoped historical line items, manual payment records, print preview through the browser and linked refunds |
| /business/reports | Date and branch filters, sales, refunds, net revenue, weighted cost of goods sold, gross profit, expenses and net operating result |
| /business-terminal/index.html | Passphrase-protected offline cash till and local provisional receipts |
| GET and POST /api/business/terminal | Catalogue synchronisation and idempotent upload of individual offline cash transactions |

The migration adds business plans, entitlements, profiles, branches, products, branch stock, movements, sales, sale items, payments, offline intake, contacts, orders, expenses, refunds and a command log. Foreign keys include organisation IDs. Browser database roles have no direct access. Server handlers scope reads and derive the actor and organisation. SQL commands recheck ownership and entitlement and serialise mutations on the organisation entitlement row. This ordering favours correctness. High-volume checkout contention requires load testing.

Goods receipts increase stock and update weighted cost. Missing historic cost produces an unavailable profit figure. Orders alone do not increase stock. Refunds retain the original sale and optionally return goods to stock.

## Offline till and printing

Enrol a dedicated browser profile while signed in online. Use a device passphrase of at least 12 characters. The service worker caches only the static terminal shell. IndexedDB holds an AES-GCM encrypted catalogue and queue with a key derived from the passphrase. A Web Lock limits the browser profile to one active till tab. The local sales window lasts up to eight hours between successful online catalogue refreshes. Use the same account, origin and browser profile to reconcile pending transactions. Clearing browser data or losing the passphrase before synchronising can make pending transactions unrecoverable.

After reconnection each sale retains its UUID. The backend revalidates membership, prices and stock and records unresolved conflicts. Retrying an accepted sale returns the same receipt. Correct stock conflicts through a documented stock movement and retry the original transaction. Offline mode currently records cash only.

Use the receipt's Print / Save PDF control. Set paper width to 58 mm or 80 mm for a thermal receipt and select matching paper in the printer driver. Use A4 for an invoice-sized print. Printer margins and supported paper widths depend on the driver. Physical printer validation and ESC/POS bridge support remain pending.

## Release gaps

This branch is a development preview. Release gates include independent business signup and billing, broader staff roles and shifts, high-volume and concurrent terminal testing, configurable tax/discounts, variants and bulk imports, returns reconciliation, customer credit, advanced supplier and industry workflows, hardware printing and cooperative regression checks on a full staging clone. Catalogue and operational lists currently have bounded display sizes. Offline conflicts are visible to the owner, with manual retry at the originating till. Receipt sharing, automatic verified payments and background sync while the browser is closed are pending.
