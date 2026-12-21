"use client";
import { AppLoading } from "@/components/shared/page-loading";
import { validPassword } from "@/lib/auth-input";

import type React from "react";
import { useState, useEffect, Suspense } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertCircle, CheckCircle2, Loader2, LockKeyhole } from "lucide-react";
import Link from "next/link";
import { usePortalHref } from "@/components/auth/portal-host";
import { useRouter, useSearchParams } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";

// Inner component that uses useSearchParams, so it must be wrapped in Suspense
function ResetPasswordForm() {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [isTokenFlow, setIsTokenFlow] = useState(false);
  const [tokenEmail, setTokenEmail] = useState("");
  const [resetToken, setResetToken] = useState("");
  const router = useRouter();
  const searchParams = useSearchParams();
  const portalHref = usePortalHref();
  const loginPath = portalHref(
    searchParams.get("portal") === "staff" ? "/staff/login" : "/auth/login",
  );

  useEffect(() => {
    const token = searchParams.get("token");
    const email = searchParams.get("email");

    if (token && email) {
      setIsTokenFlow(true);
      setResetToken(token);
      setTokenEmail(decodeURIComponent(email));
    }
  }, [searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    if (password !== confirmPassword) {
      setError("Passwords do not match");
      setIsLoading(false);
      return;
    }

    if (!validPassword(password)) {
      setError(
        "Use 8–72 characters with uppercase, lowercase, a number and a symbol",
      );
      setIsLoading(false);
      return;
    }

    try {
      if (isTokenFlow) {
        const response = await fetch("/api/cooperative/reset-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            token: resetToken,
            email: tokenEmail,
            password: password,
          }),
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Failed to reset password");
        }
      } else {
        const supabase = createClient();
        const { error: updateError } = await supabase.auth.updateUser({
          password: password,
        });

        if (updateError) throw updateError;
        // A recovery session has no cooperative portal grant. Clear it before login.
        await supabase.auth.signOut({scope:"local"});
      }

      setSuccess(true);
      setTimeout(() => {
        router.push(loginPath);
      }, 2000);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "An error occurred. Please try again.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  if (success) {
    return (
      <AuthShell
        title="Password updated"
        icon={<CheckCircle2 className="size-7" aria-hidden="true" />}
        description="Your password has been changed. Redirecting you to login..."
      >
        <Button asChild className="w-full">
          <Link href={loginPath}>Continue to login</Link>
        </Button>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Create a new password"
      icon={<LockKeyhole className="size-7" aria-hidden="true" />}
      description="Choose a strong password you have not used before."
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <Alert variant="destructive">
            <AlertCircle className="size-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <div className="space-y-2">
          <Label htmlFor="password">New password</Label>
          <Input
            id="password"
            type="password"
            placeholder="Enter new password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={6}
            className="h-11"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="confirmPassword">Confirm password</Label>
          <Input
            id="confirmPassword"
            type="password"
            placeholder="Confirm new password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
            minLength={6}
            className="h-11"
          />
          <p className="text-xs text-muted-foreground">
            Use at least 6 characters.
          </p>
        </div>

        <Button type="submit" size="lg" className="w-full" disabled={isLoading}>
          {isLoading ? (
            <>
              <Loader2 className="mr-2 size-4 animate-spin" />
              Updating password...
            </>
          ) : (
            "Update password"
          )}
        </Button>

        <Button asChild variant="ghost" className="w-full">
          <Link href={loginPath}>Cancel</Link>
        </Button>
      </form>
    </AuthShell>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<AppLoading label="Opening password reset" />}>
      <ResetPasswordForm />
    </Suspense>
  );
}
