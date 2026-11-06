# Cloudflare Turnstile

Create a Managed Turnstile widget in Cloudflare's dashboard. Add each hostname serving the application (including production aliases/custom domains). Use a separate development widget allowing localhost and 127.0.0.1 for random-port local development; hostnames do not include ports. Preview deployment hostnames need explicit authorization in the widget as appropriate.

Configure these together in Vercel and local environment files:

- NEXT_PUBLIC_TURNSTILE_SITE_KEY: widget site key, safe for browser rendering.
- TURNSTILE_SECRET_KEY: matching private secret, server only.

Redeploy after configuration because the public site key is embedded at build time. Never put the secret in a NEXT_PUBLIC variable or commit it. Neither real keys nor dummy keys have been installed by this change. Production protection remains inactive until keys are provisioned. Unconfigured installations remain usable; configuring either key requires both keys and valid verification. TURNSTILE_ENABLED=true can explicitly require verification and fail closed if configuration is incomplete.

Login (cooperative, member, staff and super-admin), member registration, cooperative registration, and registration-code sends are protected. Legacy login/signup aliases delegate to the protected handlers. Email-code verification retains its private browser proof and attempt limits; MFA verification retains its existing session/challenge controls.

Each protected request submits a single-use widget token. Server-side Siteverify checks success, the expected login/signup action and the exact hostname that received the request. Expired/replayed/invalid tokens are rejected. Provider outages return a retryable service error; they do not bypass verification. The widget resets after requests and handles expiry and load errors.

Acceptance: test valid sign-in, bad password followed by retry, email-code send/resend, code verification before checkout, expired token, blocked script, wrong-host token, replay, and existing MFA flows on an authorized hostname. Automated tests mock Siteverify; real widget acceptance requires provisioned keys.
