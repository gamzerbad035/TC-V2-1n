"use client";
import { AppLoading } from "@/components/shared/page-loading";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
function AccountAction() {
  const params = useSearchParams();
  const purpose = params.get("purpose");
  const token = params.get("token");
  const reset = purpose === "reset";
  const setup = reset && params.get("setup") === "1";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  return (
    <AuthShell
      title={
        done
          ? reset
            ? setup
              ? "Account ready"
              : "Password updated"
            : "Email verified"
          : reset
            ? setup
              ? "Set up your member account"
              : "Choose a new password"
            : "Verify your email"
      }
      description={
        done
          ? "Continue to sign in to access your membership."
          : "This link expires after one hour and can be used once."
      }
    >
      {done ? (
        <Button asChild className="w-full">
          <Link href="/member/login">Continue to login</Link>
        </Button>
      ) : (
        <form
          className="space-y-5"
          onSubmit={async (e) => {
            e.preventDefault();
            setError("");
            if (reset && password !== confirm) {
              setError("Passwords do not match");
              return;
            }
            setBusy(true);
            try {
              const response = await fetch("/api/member/auth/account-action", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ token, purpose, password }),
              });
              const result = await response.json();
              if (!response.ok) throw new Error(result.error);
              setDone(true);
            } catch (err) {
              setError(err instanceof Error ? err.message : "Request failed");
            } finally {
              setBusy(false);
            }
          }}
        >
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          {reset && (
            <>
              <Label htmlFor="password">New password</Label>
              <Input
                id="password"
                type="password"
                autoComplete="new-password"
                minLength={8}
                maxLength={72}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                8–72 characters, with uppercase, lowercase, a number and a
                symbol.
              </p>
              <Label htmlFor="confirm">Confirm password</Label>
              <Input
                id="confirm"
                type="password"
                autoComplete="new-password"
                required
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </>
          )}
          <Button
            className="w-full"
            disabled={
              busy || !token || !["verify", "reset"].includes(purpose || "")
            }
          >
            {busy
              ? "Please wait…"
              : reset
                ? setup
                  ? "Complete account setup"
                  : "Reset password"
                : "Verify email address"}
          </Button>
          <Link
            href="/member/login"
            className="block text-center text-sm underline"
          >
            Back to login
          </Link>
        </form>
      )}
    </AuthShell>
  );
}
export default function Page() {
  return (
    <Suspense fallback={<AppLoading label="Opening account" />}>
      <AccountAction />
    </Suspense>
  );
}
