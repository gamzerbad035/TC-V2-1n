import { createHash, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { normalizeEmail } from "@/lib/auth-input";

// Use the same server-side counter for password and TOTP, across browsers.
export function administrativeAttempt(email: string | undefined) {
  const account = normalizeEmail(email);
  if (!account) throw Error("Administrative account unavailable");
  const key = createHash("sha256")
    .update("admin-sign-in:" + account)
    .digest("hex");
  const attempt = randomUUID();
  let held = false;
  async function run(
    action: "begin" | "failure" | "release" | "success" | "check",
  ) {
    const { data, error } = await createAdminClient().rpc(
      "administrative_sign_in_attempt",
      {
        p_key: key,
        p_attempt: attempt,
        p_action: action,
      },
    );
    if (error || !Number.isInteger(data))
      throw Error("Sign-in state unavailable");
    held = action === "begin" && data === 0;
    if (data === 0) return null;
    const busy = data === -1;
    const retry = busy ? 2 : data;
    return NextResponse.json(
      {
        code: busy ? "SIGN_IN_BUSY" : "SIGN_IN_LOCKED",
        error: busy
          ? "A sign-in attempt is already in progress. Please wait."
          : `Sign-in is locked for 24 hours after three failed attempts.`,
        retryAfter: retry,
      },
      {
        status: 429,
        headers: { "Retry-After": String(retry), "Cache-Control": "no-store" },
      },
    );
  }
  return {
    run,
    async release() {
      if (held)
        await run("release").catch(() =>
          console.error("Administrative attempt release failed"),
        );
    },
  };
}
