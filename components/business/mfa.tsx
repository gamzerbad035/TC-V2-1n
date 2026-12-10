"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
export function BusinessMfa() {
  const [message, setMessage] = useState("");
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const code = String(new FormData(e.currentTarget).get("code"));
        const auth = createClient().auth.mfa;
        const factors = await auth.listFactors();
        const factor = factors.data?.totp.find((x) => x.status === "verified");
        if (!factor) {
          setMessage("Authenticator factor unavailable.");
          return;
        }
        const result = await auth.challengeAndVerify({
          factorId: factor.id,
          code,
        });
        if (result.error) setMessage("Check the code and retry.");
        else location.reload();
      }}
    >
      <label>
        Authenticator code{" "}
        <input
          name="code"
          autoComplete="one-time-code"
          inputMode="numeric"
          required
        />
      </label>
      <button>Verify</button>
      <p role="status">{message}</p>
    </form>
  );
}
