"use client";
import { signInDestination } from "@/lib/portal-domains";
import { queueAuthNotice } from "@/lib/auth-feedback";
import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { AuthLayout } from "@/components/auth/auth-layout";
import { useSignOutConfirmation } from "@/components/shared/use-sign-out-confirmation";
import type { BrowserAccount } from "@/lib/browser-account-policy";

export function ExistingAccount({ account }: { account: BrowserAccount }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { confirmSignOut, signOutDialog } = useSignOutConfirmation();
  async function signOut() {
    if (!(await confirmSignOut())) return;
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/account/logout", { method: "POST" });
      if (!r.ok) throw Error("Unable to sign out. Please retry.");
      const target = signInDestination(window.location.hostname);
      queueAuthNotice("signed_out", target);
      window.location.href = target;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to sign out");
      setBusy(false);
    }
  }
  return (
    <AuthLayout
      title="You’re already signed in"
      subtitle={`This browser is using your ${account.label} account.`}
    >
      <p className="mb-6 text-sm text-slate-300">
        Sign out of this account before signing in with another account.
      </p>
      <div className="space-y-3">
        {account.portal !== "native" && (
          <Button asChild className="w-full">
            <Link href={account.href}>
              {account.ready ? "Go to account" : "Continue verification"}
            </Link>
          </Button>
        )}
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
