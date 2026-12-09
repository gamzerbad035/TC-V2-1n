"use client";
import { authRequest, authRequestMessage } from "@/lib/auth-request";
import { useCooperativePortal } from "@/components/auth/portal-host";
import { useTurnstile } from "@/components/auth/turnstile";
import { queueAuthNotice } from "@/lib/auth-feedback";

import {
  requestSignInLocation,
  pendingSignInLocation,
  clearSignInLocation,
} from "@/lib/request-sign-in-location";
import type React from "react";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "@/components/shared/portal-link";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  HelpCircle,
  Loader2,
  Lock,
  Mail,
} from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AuthLayout } from "@/components/auth/auth-layout";

const inputClass =
  "h-12 border-white/10 bg-white/5 pl-10 text-white placeholder:text-gray-500 focus:border-[#00B9F2] focus:ring-[#00B9F2]/20";

export default function StaffLoginPage() {
  const bot = useTurnstile("login");
  const router = useRouter();
  const cooperative = useCooperativePortal();
  useEffect(() => {
    if (cooperative) setCooperativeId(cooperative.cooperativeId);
  }, [cooperative]);
  const [cooperativeId, setCooperativeId] = useState(
    cooperative?.cooperativeId || "",
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mfaRequired, setMfaRequired] = useState(false);
  const [code, setCode] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorDetails, setErrorDetails] = useState<{
    message?: string;
    hint?: string;
  } | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorDetails(null);

    if (!cooperativeId || !email || !password) {
      toast.error("Please fill in all fields");
      return;
    }

    setIsLoading(true);

    try {
      const loginLocation = mfaRequired
        ? pendingSignInLocation()
        : await requestSignInLocation();
      const response = await authRequest("/api/staff/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          turnstileToken: bot.token,
          cooperativeId,
          email,
          password,
          code,
          signInLocation: loginLocation,
        }),
      });

      const data = await response.json();
      bot.reset();

      if (data.mfaRequired) {
        setMfaRequired(true);
        setIsLoading(false);
        return;
      }
      if (!response.ok) {
        setErrorDetails({
          message: data.message || data.error || "Login failed",
          hint: data.hint,
        });
        toast.error(data.error || "Login failed");
        setIsLoading(false);
        return;
      }

      clearSignInLocation();
      queueAuthNotice("signed_in", "/staff/dashboard");
      router.push("/staff/dashboard");
      router.refresh();
    } catch (error: unknown) {
      bot.reset();

      toast.error(authRequestMessage(error));
      setIsLoading(false);
    }
  };

  return (
    <AuthLayout
      badge="Staff Portal"
      title="Staff Login"
      subtitle="Your cooperative staff workspace"
    >
      {errorDetails && (
        <Alert className="mb-6 border-red-500/30 bg-red-500/10 text-red-200">
          <AlertCircle className="h-4 w-4 text-red-400" />
          <AlertDescription className="ml-2">
            <p className="font-semibold">{errorDetails.message}</p>
            {errorDetails.hint && (
              <p className="mt-1 text-sm opacity-80">{errorDetails.hint}</p>
            )}
          </AlertDescription>
        </Alert>
      )}
      <form onSubmit={handleLogin} className="space-y-5">
        {mfaRequired && (
          <div className="space-y-2">
            <Label htmlFor="staff-code">Authenticator code</Label>
            <Input
              id="staff-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(event) =>
                setCode(event.target.value.replace(/\D/g, ""))
              }
              required
              className={inputClass}
            />
          </div>
        )}
        <div className="space-y-2">
          <Label htmlFor="cooperativeId" className="text-gray-300">
            Cooperative ID
          </Label>
          <div className="relative">
            <Building2
              className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-500"
              aria-hidden="true"
            />
            <Input
              id="cooperativeId"
              type="text"
              placeholder="e.g., COOP001"
              value={cooperativeId}
              onChange={(e) => setCooperativeId(e.target.value.toUpperCase())}
              required
              className={`${inputClass} font-mono`}
            />
          </div>
          <p className="text-xs text-gray-500">
            Ask your cooperative admin for the ID
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="email" className="text-gray-300">
            Email Address
          </Label>
          <div className="relative">
            <Mail
              className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-500"
              aria-hidden="true"
            />
            <Input
              id="email"
              type="email"
              placeholder="staff@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className={inputClass}
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="password" className="text-gray-300">
            Password
          </Label>
          <div className="relative">
            <Lock
              className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-500"
              aria-hidden="true"
            />
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className={`${inputClass} pr-12`}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300"
            >
              {showPassword ? (
                <EyeOff className="h-5 w-5" />
              ) : (
                <Eye className="h-5 w-5" />
              )}
            </button>
          </div>
        </div>

        {bot.field}
        <Button
          type="submit"
          disabled={isLoading || !bot.ready}
          size="lg"
          className="h-12 w-full text-base font-semibold"
        >
          {isLoading ? (
            <>
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              Signing in...
            </>
          ) : (
            <>
              Sign In
              <ArrowRight className="ml-2 h-5 w-5" />
            </>
          )}
        </Button>
      </form>

      <div className="mt-6 flex items-start gap-3 rounded-xl border border-white/[0.06] bg-white/[0.03] p-4">
        <HelpCircle
          className="mt-0.5 h-5 w-5 shrink-0 text-gray-500"
          aria-hidden="true"
        />
        <p className="text-sm text-gray-400">
          <strong className="text-gray-300">Forgot password?</strong> Contact
          your cooperative administrator to reset it.
        </p>
      </div>

      <div className="mt-6 flex items-center justify-center gap-4 text-sm">
        <Link
          href="/member/login"
          className="text-gray-400 transition-colors hover:text-white"
        >
          Member Login
        </Link>
        <span className="text-gray-600" aria-hidden="true">
          |
        </span>
        <Link
          href="/auth/login"
          className="text-gray-400 transition-colors hover:text-white"
        >
          Cooperative Admin
        </Link>
      </div>
    </AuthLayout>
  );
}
