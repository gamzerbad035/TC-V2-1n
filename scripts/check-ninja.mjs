import { ninjaClient } from "../lib/ninja-server.mjs";
if (
  process.env.VERCEL_ENV === "preview" &&
  process.env.VERCEL_GIT_COMMIT_REF === "feat/ninja-member-kyc"
) {
  const api = ninjaClient();
  if (!api?.sandbox) {
    console.log(
      "Ninja sandbox preflight skipped. No valid sandbox configuration.",
    );
  } else {
    try {
      await api.smoke();
      console.log(
        "Ninja sandbox passed: test NIN match, hosted link, status and cancellation.",
      );
    } catch (e) {
      const safe =
        /^(Ninja HTTP [0-9]{3}|Flow list|Multiple flows|Flow mismatch|Flow ID|Session ID|Invalid session|Unmatched verification|Invalid verification link|Sandbox identity|Sandbox pending)$/;
      console.error(
        "Ninja sandbox check failed",
        safe.test(e.message) ? e.message : "connection or response",
      );
      process.exitCode = 1;
    }
  }
}
