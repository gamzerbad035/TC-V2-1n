# Page loading and sign-out repairs

The cooperative enrolment endpoint previously requested nested member and programme records from `savings_program_enrollments`. That historical table has no foreign keys, so PostgREST cannot discover the requested relationships. The request failed even with zero historical rows. The live schema confirmed both the missing relationships and an empty historical table.

The history reader now retrieves canonical and historical enrolments without embedded joins, loads related public member/programme fields explicitly within the authenticated cooperative, and preserves historical records. Canonical enrolments win when both tables describe the same member/programme. Historical duplicates are removed; archived programmes remain readable. Missing related records receive safe labels rather than causing a client crash or exposing another cooperative's data. The reader paginates enrolments and batches related lookups.

Genuine lookup failures still produce an error. The enrolment screen now shows a Retry action instead of substituting zero totals for unavailable data. The member programme endpoint also reports canonical lookup failures instead of silently ignoring them, and counts distinct enrolments from both histories. Member enrolment queries explicitly narrow organization scope.

An audit of literal table references in cooperative API routes also found a subscription endpoint querying the nonexistent `subscription_usage_tracking` table. The query is removed. The endpoint uses the authenticated cooperative and checked count queries; untracked SMS usage is reported as unavailable (`smsUsed: null`, `smsUsageAvailable: false`), not an invented zero.

Cooperative login wording is now **Sign in securely with your Cooperative ID and password.** The extra authenticator note was removed.

Sign-out confirmation is shared across cooperative, platform owner, member, staff, organization, and shared/legacy navigation. Cancel and Escape leave the session open. Only confirmation begins sign-out. Failed logout responses no longer redirect members/staff as if logout succeeded; errors remain visible for retry.

Verification: production build and TypeScript passed. All 29 automated groups passed, including enrolment precedence, missing foreign-key support, empty history, cross-tenant detail isolation, 1,001-row pagination, database failure handling, member counts and subscription loading. Browser checks exercised all seven navigation variants, cancellation, Escape, confirmed single logout request, mobile dialog layout, enrolment failure/retry, and login wording. Browser APIs used fictional fixtures. The live database check was read-only; no schema or historical records were changed.
