"use client";
import { useState } from "react";
import { AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
export default function Page() {
  const [state, set] = useState(""),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  async function confirm() {
    wait(true);
    fail("");
    try {
      const r = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "confirm",
          token: location.hash.slice(1),
        }),
      });
      const d = await r.json();
      if (!r.ok) {
        fail(d.error);
        return;
      }
      history.replaceState(null, "", location.pathname);
      set(
        [
          d.enquiry
            ? "We’ve received your enquiry. Our team will reply by email."
            : "",
          d.subscribed
            ? "You’re subscribed to CoovantaOS newsletters and product updates."
            : "",
        ].join(" "),
      );
    } catch {
      fail("Please check your connection and try again.");
    } finally {
      wait(false);
    }
  }
  return (
    <AuthShell
      title={state ? "Email confirmed" : "Confirm your request"}
      description="CoovantaOS newsletters and enquiries"
    >
      {state ? (
        <p role="status">{state}</p>
      ) : (
        <>
          <p className="mb-5">
            Confirm only if you requested the email you received from
            CoovantaOS.
          </p>
          <Button disabled={busy} className="w-full" onClick={confirm}>
            {busy ? "Confirming…" : "Confirm my request"}
          </Button>
          {error && (
            <p role="alert" className="mt-4">
              {error}
            </p>
          )}
        </>
      )}
      <a className="mt-6 block underline" href="/">
        Back to CoovantaOS
      </a>
    </AuthShell>
  );
}
