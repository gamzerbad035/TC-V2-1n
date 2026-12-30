"use client";
import { authRequest, authRequestMessage } from "@/lib/auth-request";
import { queueAuthNotice } from "@/lib/auth-feedback";
import {
  pendingSignInLocation,
  clearSignInLocation,
} from "@/lib/request-sign-in-location";
import { useState, type FormEvent } from "react";
import Link from "@/components/shared/portal-link";
import { createClient } from "@/lib/supabase/client";
import { CooperativePortalIdentity } from "@/components/auth/portal-host";
import { Logo } from "@/components/landing/logo";
import { Button } from "@/components/ui/button";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import { Label } from "@/components/ui/label";
export default function CooperativeMfa() {
  const [code, setCode] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function verify(e: FormEvent) {
    e.preventDefault();
    if (busy || code.length !== 6) return;
    setBusy(true);
    setError("");
    try {
      const s = createClient();
      const { data, error } = await s.auth.mfa.listFactors();
      if (error) throw error;
      const factor = data.totp.find((f) => f.status === "verified");
      if (!factor) throw Error("Sign in again with your Cooperative ID.");
      const r = await authRequest("/api/auth/cooperative-mfa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          factorId: factor.id,
          code,
          signInLocation: pendingSignInLocation(),
        }),
      });
      const d = await r.json();
      if (
        !r.ok ||
        !["/auth/cooperative", "/auth/cooperative/subscription"].includes(
          d.redirectTo,
        )
      )
        throw Error(d.error || "Sign in again with your Cooperative ID.");
      clearSignInLocation();
      queueAuthNotice("signed_in", d.redirectTo);
      window.location.href = d.redirectTo;
    } catch (e) {
      setCode("");
      setError(authRequestMessage(e, "Verification failed. Please try again."));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="grid min-h-dvh grid-rows-[1fr_auto_1fr] bg-[#0a0f1c] px-4 text-center text-white">
      <header className="flex items-end justify-center py-4">
        <Link href="/" aria-label="CoovantaOS home">
          <Logo tone="light" />
        </Link>
      </header>

      <main className="mx-auto w-full min-w-0 max-w-md rounded-2xl border border-white/10 bg-[#141b2b] px-4 py-6 shadow-2xl shadow-black/20 sm:px-8">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          Verify your sign-in
        </h1>
        <p id="mfa-help" className="mx-auto mb-6 mt-2 max-w-xs text-balance text-sm leading-6 text-slate-300">
          Enter the six-digit code from your authenticator app.
        </p>
        <CooperativePortalIdentity />
        <form onSubmit={verify} className="space-y-5">
          <div className="space-y-3">
            <Label htmlFor="mfa-code" className="justify-center text-white">
              Authenticator code
            </Label>
            <InputOTP
              id="mfa-code"
              maxLength={6}
              pushPasswordManagerStrategy="none"
              value={code}
              onChange={(value) => {
                setCode(value);
                if (error) setError("");
              }}
              pasteTransformer={(text) => text.replace(/\D/g, "")}
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern={REGEXP_ONLY_DIGITS}
              required
              readOnly={busy}
              aria-invalid={!!error}
              aria-describedby={error ? "mfa-help mfa-error" : "mfa-help"}
              containerClassName="mx-auto w-full"
            >
              <InputOTPGroup aria-hidden="true" className="grid w-full grid-cols-6 gap-1.5 sm:gap-2.5">
                {Array.from({ length: 6 }, (_, index) => (
                  <InputOTPSlot
                    key={index}
                    index={index}
                    className="h-12 w-full min-w-0 rounded-xl border border-slate-500 bg-white/5 text-2xl font-semibold tabular-nums text-white first:rounded-l-xl last:rounded-r-xl data-[active=true]:border-blue-400 data-[active=true]:ring-blue-500/30 sm:h-14 [&_.bg-foreground]:bg-white"
                  />
                ))}
              </InputOTPGroup>
            </InputOTP>
          </div>
          {error && (
            <p id="mfa-error" role="alert" className="text-sm text-red-300">
              {error}
            </p>
          )}
          <Button type="submit" className="h-11 w-full" disabled={busy || code.length !== 6}>
            {busy ? "Verifying…" : "Verify and continue"}
          </Button>
        </form>
        <p className="mt-5 text-pretty text-sm leading-5 text-slate-400">
          Lost your authenticator? Contact CoovantaOS support for help recovering access.
        </p>
        <Link href="/auth/login" className="mt-4 inline-block text-sm font-medium text-blue-300 hover:underline">
          Return to sign in
        </Link>
      </main>

      <footer className="px-4 pb-16 pt-4 text-xs leading-5 text-slate-400 sm:pb-6">
        By continuing, you agree to our{" "}
        <Link href="/terms" className="text-blue-300 hover:underline">Terms of Service</Link>
        {" "}and{" "}
        <Link href="/privacy" className="text-blue-300 hover:underline">Privacy Policy</Link>
      </footer>
    </div>
  );
}
