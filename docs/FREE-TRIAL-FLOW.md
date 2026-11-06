# Seven-day free trial

The homepage trial buttons open `/auth/register-org?plan=trial` directly. No demo request, payment or card entry is required for this plan. Registration still verifies the administrator email and submits the cooperative for its existing background approval. The full seven-day term begins when approval activates the account; waiting for review does not consume trial time. This rollout does not bypass background approval.

The trial includes up to ten members, one administrator and core member, savings and loan tracking. Email alerts/support remain available. Paid staff roles, SMS broadcasts, advanced reports and data exports retain their paid-plan gates. Trial membership capacity now has a database trigger shared by manually created and self-registered members; all existing member rows count toward the ten-member allocation. Existing records are not deleted or trimmed. Upgrading removes the trial-only capacity constraint.

The existing verified-payment upgrade flow remains available before or after expiry through the owner's Subscription page. A paid plan is applied only through the established server-verified payment flow; changing a query parameter cannot activate it. Trial re-selection is rejected by subscription checkout, and repeating background approval cannot reset the clock.

At expiry, protected cooperative business access stops while owner billing remains available. Member business pages/API actions now also require the cooperative's active subscription, with a clear paused-access page instead of a sign-in loop. Members retain account/security/sign-out access; the platform retains their records. Once the cooperative renews, checking access again reopens their workspace.

The daily expiry worker calls a private row-locked operation. It rechecks the fresh subscription before changing it, so a renewal completed after the worker's initial query is preserved. Due scheduled paid terms are activated first. Legacy trials missing an end date receive exactly start + seven days, rather than fourteen; missing start dates fail closed. Expiry, activity and in-app notice commit atomically, and repeated calls do not repeat expiry events. Email notifications follow the existing private best-effort email delivery policy. No existing account term or balance is changed simply by applying the migration.

## Mobile layout

The header keeps compact navigation until wide screens; trial CTAs wrap and use the available width on phones. Hero/grid children can shrink within the viewport, pricing cards use smaller phone padding and flexible price labels, and the comparison table scrolls within its own container. These styles are scoped to the landing page.

## Release and validation

Apply `20261024153612_trial_limits_and_expiry.sql`, then deploy the accompanying frontend/API code together. The migration adds a trial-capacity trigger and private expiry function; the existing daily Vercel expiry schedule remains unchanged. Local development does not invoke scheduled cron jobs automatically.

Regression tests cover direct trial navigation, no-checkout onboarding, seven days from approval, no repeated approval reset, the ten-member limit and paid upgrade, repaired/missing dates, concurrent renewal protection, due scheduled plans, expiry/audit rollback, member access boundaries and paid-feature restrictions. A production build is required. Signed-in browser acceptance and narrow-screen visual verification remain separate checks; the local browser download was unavailable in this environment.
