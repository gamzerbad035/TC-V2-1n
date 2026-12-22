# Member offers and savings review

## Navigation and cooperative ownership

Members apply directly from My loans. Older loan links can only select an active loan type returned by the signed member’s cooperative. Cooperative offers contains services and savings programmes. Savings offers open /member/savings?tab=programmes&programme=<id> and display that programme's terms before joining. Unavailable or closed offers show a clear message. URLs never initiate enrolment, contributions or loan applications.

The maintained member pages are Overview, Wallet, Savings, Loans, Cooperative offers, Applications and Profile. Old /member/finance bookmarks redirect to the maintained savings, loans or wallet page. Programme savings links select the programme tab. The duplicate programme/personal savings screens and unreachable tab are removed. Funded loans have an explicit repayment action which loads a fresh wallet and uses the existing atomic, retry-safe repayment API.

Applications retain loans after disbursement/completion, and all reads are scoped to the signed member and cooperative. Profile and applications responses return a minimal cooperative identity and omit member credentials. Fetch failures show retry states instead of blank pages or false empty histories. Wallet savings totals use the same totals RPC as the overview and include personal goals and cooperative programmes.

## Personal goals

Creation follows Details → Review → Confirm, with an explicit acknowledgement. Choose flexible access, target lock, date lock or both. The withdrawal date is labelled as an actual restriction. Creation starts at zero; funding is a separate wallet action. No scheduled deductions or returns are promised.

Both POST savings routes call one validation/creation helper. It validates text types/lengths, positive amounts with two decimal places, actual calendar dates and boolean options. Past dates cannot create new goals. Identity comes only from the signed session. The create form sends a UUID Idempotency-Key, used as the goal's primary key. Interrupted retries return the same owned goal; a key reused for different terms cannot create or overwrite a goal. This requires no migration. Legacy callers without a key remain compatible; they should adopt the key for replay protection.

Deposits, releases and programme contributions continue to use the existing financial RPCs. Completed personal goals now expose eligible wallet release, subject to date/target locks and pending reservations. Programme contributions respect the cooperative limits and refresh wallet/enrolment data. Programme releases remain subject to cooperative handling; no bank payout is implied.

## Validation and limits

Read-only live checks confirmed the deployed goal columns, numeric(15,2) target precision and UTC database dates. Date comparisons match the deployed UTC financial functions (01:00 WAT). 33 validation assertions and 9 creation-handler scenarios passed in the orchestration JavaScript runtime using the same source with TypeScript annotations removed and a mocked database. These checks do not execute React, PostgREST or the production database.

Added tests/member-savings-goals.test.mjs for the repository test suite. The execution workspace was unavailable during source preparation, so local commands could not run. Vercel subsequently compiled source commit 27cf0490085db695f500c82dbf17b7a41b514d25, completed its TypeScript check and production build, and marked its preview READY. The repository test suite and signed-in browser flows have NOT been rerun for this revision. Earlier test-suite results apply only to earlier commits.

Before release, run:

    pnpm test:security
    pnpm typecheck
    pnpm build

Then verify with test accounts: each legacy link opens only available terms; inactive/cross-cooperative IDs are rejected; pending members cannot fund/apply; both withdrawal locks and reservations hold; create retry adds only one zero-funded goal; programme enrolment/contributions refresh balances; eligible completed goals can release; loan repayment updates both balances once; unavailable APIs show Retry. Test Paystack in test mode. No live money movement was performed for this review.

The existing broad legacy RLS rollout and release limitations documented elsewhere in this PR remain outstanding. This revision does not change database privileges, balances, programme terms, subscription entitlements or payout rules.
