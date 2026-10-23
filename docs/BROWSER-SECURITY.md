# Browser source protection

HTML, CSS, browser JavaScript and responses delivered to a visitor remain visible in their browser. Disabling right-click or developer tools cannot protect them.

Production explicitly disables browser source maps and the framework identification header. Responses use `nosniff` and a strict cross-origin referrer policy. Privileged Supabase entry points import `server-only`, so Next.js rejects their accidental inclusion in a client component dependency tree.

Keep private credentials in server environment variables. Never prefix a private credential with `NEXT_PUBLIC_`; public Supabase and Paystack keys are intentionally browser-visible. Server endpoints must authenticate callers, check permissions and return only necessary data. The payment settings endpoint returns secret-key presence rather than the stored secret.

Use `pnpm build` and `pnpm start` for a local production preview. Development mode intentionally provides readable code and debugging information. Vercel must deploy a production build. These settings do not hide the GitHub repository or prevent copying public frontend assets.

Run `node --test tests/browser-exposure.test.mjs` for the configuration and public-variable regression checks. A passing scan is not a complete security audit of every API response.
