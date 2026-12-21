"use client";
import { signInDestination } from "@/lib/portal-domains";
import { queueAuthNotice } from "@/lib/auth-feedback";
import { useState } from "react";
import { RefreshCw, ShieldCheck } from "lucide-react";
import { AuthLayout } from "@/components/auth/auth-layout";
import { Button } from "@/components/ui/button";
import { useSignOutConfirmation } from "@/components/shared/use-sign-out-confirmation";

export function SessionRecovery() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { confirmSignOut, signOutDialog } = useSignOutConfirmation();
  async function signOut() {
    if (!(await confirmSignOut())) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/account/logout", { method: "POST" });
      if (!response.ok)
        throw Error("Sign out could not complete. Please retry.");
      const target = signInDestination(window.location.hostname);
      queueAuthNotice("signed_out", target);
      window.location.href = target;
    } catch (error) {
      setError(error instanceof Error ? error.message : "Please retry.");
      setBusy(false);
    }
  }
  return (
    <AuthLayout
      title="Let’s reconnect your account"
      subtitle="We couldn’t verify your session right now."
    >
      <div className="mb-6 flex gap-3 rounded-xl border border-white/10 bg-white/5 p-4 text-sm leading-6 text-slate-300">
        <ShieldCheck
          aria-hidden="true"
          className="mt-1 size-5 shrink-0 text-indigo-300"
        />
        <p>
          Your account stays protected. Retry to continue, or sign out to start
          a new session.
        </p>
      </div>
      <div className="space-y-3">
        <Button
          className="w-full"
          disabled={busy}
          onClick={() => window.location.reload()}
        >
          <RefreshCw className="mr-2 size-4" aria-hidden="true" />
          Retry connection
        </Button>
        <Button
          variant="outline"
          className="w-full"
          disabled={busy}
          onClick={signOut}
        >
          {busy ? "Signing out…" : "Sign out"}
        </Button>
        {error && (
          <p role="alert" className="text-sm text-red-300">
            {error}
          </p>
        )}
      </div>
      {signOutDialog}
    </AuthLayout>
  );
}
