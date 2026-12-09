"use client";
import { authRequest, authRequestMessage } from "@/lib/auth-request";
import { queueAuthNotice } from "@/lib/auth-feedback";
import {
  pendingSignInLocation,
  clearSignInLocation,
} from "@/lib/request-sign-in-location";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "@/components/shared/portal-link";
import { createClient } from "@/lib/supabase/client";
import { AuthLayout } from "@/components/auth/auth-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
export default function CooperativeMfa() {
  const [code, setCode] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const router = useRouter();
  async function verify(e: FormEvent) {
    e.preventDefault();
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
      setError(authRequestMessage(e, "Verification failed. Please try again."));
    } finally {
      setBusy(false);
    }
  }
  return (
    <AuthLayout
      title="Verify your sign in"
      subtitle="Enter the six-digit code from your authenticator app"
    >
      <form onSubmit={verify} className="space-y-5">
        <Label htmlFor="mfa-code" className="text-white">
          Authenticator code
        </Label>
        <Input
          id="mfa-code"
          value={code}
          onChange={(e) =>
            setCode(e.target.value.replace(/\D/g, "").slice(0, 6))
          }
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          required
          className="h-12 bg-white/5 text-white"
        />
        {error && (
          <p role="alert" className="text-sm text-red-300">
            {error}
          </p>
        )}
        <Button className="w-full" disabled={busy || code.length !== 6}>
          {busy ? "Verifying…" : "Verify and continue"}
        </Button>
      </form>
      <p className="mt-5 text-sm text-slate-400">
        Lost your authenticator? Contact CoovantaOS support for identity-verified
        recovery.
      </p>
      <Link href="/auth/login" className="mt-4 block text-sm text-indigo-300">
        Return to sign in
      </Link>
    </AuthLayout>
  );
}
