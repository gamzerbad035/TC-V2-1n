"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function PhoneCheck({
  changed,
  verified,
  onVerified,
}: {
  changed: boolean;
  verified: boolean;
  onVerified: () => void;
}) {
  const [pending, setPending] = useState(false),
    [sent, setSent] = useState(false),
    [pin, setPin] = useState(""),
    [error, setError] = useState("");
  if (changed)
    return (
      <p className="text-xs text-muted-foreground">
        Save your new phone number before verifying it.
      </p>
    );
  if (verified)
    return (
      <p role="status" className="text-xs font-medium text-emerald-700">
        Phone verified
      </p>
    );
  async function submit(check: boolean) {
    setPending(true);
    setError("");
    try {
      const r = await fetch(
        check ? "/api/phone/verify-otp" : "/api/phone/send-otp",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(check ? { pin } : {}),
        },
      );
      const data = await r.json();
      if (!r.ok || !data.success)
        throw Error(data.error || "Verification unavailable.");
      if (check && data.verified) onVerified();
      else {
        setSent(true);
        setPin("");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Verification unavailable.");
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="space-y-2">
      {sent && (
        <>
          <p className="text-xs text-muted-foreground">
            Enter the six digits from N-Alert within five minutes.
          </p>
          <div className="flex gap-2">
            <Input
              aria-label="Verification code"
              autoComplete="one-time-code"
              maxLength={6}
              inputMode="numeric"
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
            />
            <Button
              type="button"
              disabled={pending || pin.length !== 6}
              onClick={() => submit(true)}
            >
              Verify
            </Button>
          </div>
        </>
      )}
      <Button
        variant="link"
        size="sm"
        className="p-0 h-auto"
        type="button"
        disabled={pending}
        onClick={() => submit(false)}
      >
        {pending
          ? "Please wait…"
          : sent
            ? "Request another code"
            : "Send verification code"}
      </Button>
      {error && (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
