"use client";
import { authRequest, authRequestMessage } from "@/lib/auth-request";
import { useTurnstile } from "@/components/auth/turnstile";
import { queueAuthNotice } from "@/lib/auth-feedback";

import React from "react";
import {
  requestSignInLocation,
  pendingSignInLocation,
  clearSignInLocation,
} from "@/lib/request-sign-in-location";

import { useState } from "react";
import Link from "@/components/shared/portal-link";
import Image from "next/image";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Eye,
  EyeOff,
  AlertCircle,
  Shield,
  Mail,
  Lock,
  ArrowRight,
} from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function SuperAdminLoginPage() {
  const bot = useTurnstile("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  // MFA state
  const [requiresMFA, setRequiresMFA] = useState(false);
  const [mfaCode, setMfaCode] = useState("");
  const [factorId, setFactorId] = useState("");

  const [qrCode, setQrCode] = useState("");
  const [lockedUntil, setLockedUntil] = useState(0);
  const codeInput = React.useRef<HTMLInputElement>(null);
  React.useEffect(() => {
    if (!lockedUntil) return;
    const timeout = setTimeout(
      () => {
        setLockedUntil(0);
        setErrorMessage("");
      },
      Math.max(0, lockedUntil - Date.now()),
    );
    return () => clearTimeout(timeout);
  }, [lockedUntil]);
  function showFailure(
    data: { code?: string; retryAfter?: number; error?: string },
    fallback: string,
  ) {
    if (data.code === "SIGN_IN_LOCKED" && data.retryAfter) {
      const until = Date.now() + data.retryAfter * 1000;
      setLockedUntil(until);
      setErrorMessage(
        "Sign-in is locked after three failed attempts. Try again on " +
          new Date(until).toLocaleString(undefined, {
            dateStyle: "medium",
            timeStyle: "short",
          }) +
          ".",
      );
      setPassword("");
    } else setErrorMessage(data.error || fallback);
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading || lockedUntil) return;
    setErrorMessage("");
    setIsLoading(true);

    if (!email || !password) {
      toast.error("Please fill in all fields");
      setIsLoading(false);
      return;
    }

    try {
      const signInLocation = await requestSignInLocation();
      const response = await authRequest("/api/super_admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          turnstileToken: bot.token,
          email,
          password,
          signInLocation,
        }),
      });

      const data = await response.json();
      bot.reset();

      if (!response.ok) {
        showFailure(data, "Login failed");
        setIsLoading(false);
        return;
      }

      // Check if MFA is required
      if (data.requiresMFA) {
        setRequiresMFA(true);
        setFactorId(data.factorId);

        setQrCode(data.qrCode || "");
        toast.info("Enter the verification code", {
          description:
            "Please enter the 6-digit code from your authenticator app",
        });
        setIsLoading(false);
        return;
      }

      // Redirect to super admin dashboard
      clearSignInLocation();
      queueAuthNotice("signed_in", "/auth/super_admin");
      window.location.href = "/auth/super_admin";
    } catch (error) {
      bot.reset();

      setErrorMessage(authRequestMessage(error));
      toast.error(authRequestMessage(error));
      setIsLoading(false);
    }
  };

  const handleMFAVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading || lockedUntil) return;
    setErrorMessage("");
    setIsLoading(true);

    if (!mfaCode || mfaCode.length !== 6) {
      toast.error("Please enter a valid 6-digit code");
      setIsLoading(false);
      return;
    }

    try {
      const response = await authRequest("/api/super_admin/verify-mfa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          signInLocation: pendingSignInLocation(),
          factorId,
          code: mfaCode,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        showFailure(data, "Invalid verification code");
        setMfaCode("");
        requestAnimationFrame(() => codeInput.current?.focus());
        setIsLoading(false);
        return;
      }

      clearSignInLocation();
      queueAuthNotice("signed_in", "/auth/super_admin");
      window.location.href = "/auth/super_admin";
    } catch (error) {
      console.error("MFA verification error:", error);
      setErrorMessage(
        authRequestMessage(error, "Verification failed. Please try again."),
      );
      toast.error("Verification failed. Please try again.");
      setIsLoading(false);
    }
  };

  if (requiresMFA)
    return (
      <main className="min-h-screen bg-slate-950 p-6 flex items-center justify-center">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>Verify your identity</CardTitle>
            <CardDescription>
              {qrCode
                ? "Scan this QR code with your authenticator app, then enter its code."
                : "Enter the six-digit code from your authenticator app."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleMFAVerification} className="space-y-5">
              {qrCode && (
                <img
                  src={qrCode}
                  alt="Scan with your authenticator app"
                  className="mx-auto h-52 w-52"
                />
              )}
              {errorMessage && (
                <Alert variant="destructive">
                  <AlertDescription>{errorMessage}</AlertDescription>
                </Alert>
              )}
              <div className="space-y-3">
                <Label htmlFor="mfa-code">Authenticator code</Label>
                <InputOTP
                  id="mfa-code"
                  ref={codeInput}
                  autoFocus
                  value={mfaCode}
                  onChange={setMfaCode}
                  maxLength={6}
                  inputMode="numeric"
                  pattern="^[0-9]*$"
                  autoComplete="one-time-code"
                  pasteTransformer={(text) =>
                    text.replace(/\D/g, "").slice(0, 6)
                  }
                  disabled={isLoading || !!lockedUntil}
                  required
                  containerClassName="w-full justify-center"
                >
                  <InputOTPGroup className="grid w-full max-w-xs grid-cols-6 gap-1.5 sm:gap-2">
                    {Array.from({ length: 6 }, (_, index) => (
                      <InputOTPSlot
                        key={index}
                        index={index}
                        className="h-11 w-full rounded-lg border text-xl font-semibold tabular-nums sm:h-14"
                      />
                    ))}
                  </InputOTPGroup>
                </InputOTP>
              </div>
              <Button
                disabled={isLoading || !!lockedUntil || mfaCode.length !== 6}
                className="w-full"
              >
                {isLoading ? "Verifying…" : "Verify and continue"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={isLoading}
                onClick={() => {
                  setRequiresMFA(false);
                  setMfaCode("");
                }}
              >
                Back to sign in
              </Button>
            </form>
          </CardContent>
        </Card>
      </main>
    );
  return (
    <div className="min-h-screen bg-[#0a0f1c] flex">
      {/* Left Panel - Branding */}
      <div className="hidden lg:flex lg:w-1/2 xl:w-[55%] relative overflow-hidden">
        {/* Background gradient effects */}
        <div className="absolute inset-0 bg-gradient-to-br from-[#0055E7]/20 via-[#0a0f1c] to-[#4c0519]/20" />
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-[#0055E7]/10 rounded-full blur-3xl animate-pulse" />
        <div
          className="absolute bottom-1/4 right-1/4 w-80 h-80 bg-[#062363]/10 rounded-full blur-3xl animate-pulse"
          style={{ animationDelay: "1.5s" }}
        />

        {/* Grid pattern overlay */}
        <div
          className="absolute inset-0 opacity-[0.03]"
          style={{
            backgroundImage: `linear-gradient(rgba(255,255,255,0.1) 1px, transparent 1px),
                           linear-gradient(90deg, rgba(255,255,255,0.1) 1px, transparent 1px)`,
            backgroundSize: "60px 60px",
          }}
        />

        <div className="relative z-10 flex flex-col justify-between p-12 xl:p-16">
          {/* Logo */}
          <div>
            <Link href="/" className="inline-flex items-center gap-3">
              <Image
                src="/coovantaos-logo.png"
                alt="CoovantaOS"
                width={180}
                height={50}
                className="brightness-0 invert"
              />
            </Link>
          </div>

          {/* Main content */}
          <div className="flex-1 flex flex-col justify-center max-w-lg">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#062363]/10 border border-[#062363]/20 text-red-400 text-sm font-medium mb-6 w-fit">
              <Shield className="h-4 w-4" />
              Administrative Portal
            </div>
            <h1 className="text-4xl xl:text-5xl font-bold text-white leading-tight mb-6">
              Platform{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#ef4444] to-[#dc2626]">
                Administration
              </span>
            </h1>
            <p className="text-lg text-gray-400 mb-12 leading-relaxed">
              Secure access to the CoovantaOS platform administration dashboard.
              Manage cooperatives, subscriptions, and system-wide settings.
            </p>

            {/* Security Features */}
            <div className="space-y-4">
              <div className="flex items-center gap-4 p-4 rounded-xl bg-white/[0.03] border border-white/[0.06]">
                <div className="h-10 w-10 rounded-lg bg-[#0055E7]/20 flex items-center justify-center">
                  <Shield className="h-5 w-5 text-[#00B9F2]" />
                </div>
                <div>
                  <h3 className="text-white font-semibold">
                    Enhanced Security
                  </h3>
                  <p className="text-sm text-gray-500">
                    Multi-factor authentication protection
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-4 p-4 rounded-xl bg-white/[0.03] border border-white/[0.06]">
                <div className="h-10 w-10 rounded-lg bg-[#062363]/20 flex items-center justify-center">
                  <Lock className="h-5 w-5 text-red-400" />
                </div>
                <div>
                  <h3 className="text-white font-semibold">Audit Logging</h3>
                  <p className="text-sm text-gray-500">
                    All actions tracked for security
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom */}
          <div className="pt-8 border-t border-white/[0.06]">
            <p className="text-sm text-gray-500">
              CoovantaOS Platform v2.0 - Secure Administration Portal
            </p>
          </div>
        </div>
      </div>

      {/* Right Panel - Form */}
      <div className="flex-1 flex flex-col lg:w-1/2 xl:w-[45%]">
        {/* Mobile logo */}
        <div className="lg:hidden p-6">
          <Link href="/">
            <Image
              src="/coovantaos-logo.png"
              alt="CoovantaOS"
              width={140}
              height={40}
              className="brightness-0 invert"
            />
          </Link>
        </div>

        <div className="flex-1 flex items-center justify-center p-6 lg:p-12">
          <div className="w-full max-w-md">
            {!requiresMFA && (
              <>
                {/* Header */}
                <div className="mb-8">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-[#0055E7] to-[#062363] flex items-center justify-center">
                      <Shield className="h-6 w-6 text-white" />
                    </div>
                    <div>
                      <h2 className="text-2xl font-bold text-white">
                        Administrative Sign-In
                      </h2>
                      <p className="text-sm text-gray-500">CoovantaOS</p>
                    </div>
                  </div>
                  <p className="text-gray-400">
                    Use your administrative account to continue.
                  </p>
                </div>

                {errorMessage && (
                  <Alert className="mb-6 bg-red-500/10 border-red-500/20 text-red-400">
                    <AlertCircle className="h-4 w-4" />
                    <AlertDescription className="ml-2">
                      {errorMessage}
                    </AlertDescription>
                  </Alert>
                )}

                <form onSubmit={handleLogin} className="space-y-5">
                  {/* Email */}
                  <div className="space-y-2">
                    <Label htmlFor="email" className="text-gray-300">
                      Admin Email Address
                    </Label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-500" />
                      <Input
                        id="email"
                        type="email"
                        placeholder="admin@coovantaos.com.ng"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                        autoComplete="email"
                        className="pl-10 h-12 bg-white/[0.05] border-white/10 text-white placeholder:text-gray-500 focus:border-red-500 focus:ring-red-500/20"
                      />
                    </div>
                  </div>

                  {/* Password */}
                  <div className="space-y-2">
                    <Label htmlFor="password" className="text-gray-300">
                      Password
                    </Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-500" />
                      <Input
                        id="password"
                        type={showPassword ? "text" : "password"}
                        placeholder="••••••••••••"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        autoComplete="current-password"
                        className="pl-10 pr-10 h-12 bg-white/[0.05] border-white/10 text-white placeholder:text-gray-500 focus:border-red-500 focus:ring-red-500/20"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="absolute right-0 top-0 h-full px-3 text-gray-500 hover:text-white hover:bg-transparent"
                        onClick={() => setShowPassword(!showPassword)}
                      >
                        {showPassword ? (
                          <EyeOff className="h-5 w-5" />
                        ) : (
                          <Eye className="h-5 w-5" />
                        )}
                      </Button>
                    </div>
                  </div>

                  {bot.field}
                  <Button
                    type="submit"
                    disabled={isLoading || !!lockedUntil || !bot.ready}
                    className="w-full h-12 bg-gradient-to-r from-[#0055E7] to-[#062363] hover:from-[#0044B8] hover:to-red-800 text-white font-semibold"
                  >
                    {isLoading ? (
                      <span className="flex items-center gap-2">
                        <svg
                          className="animate-spin h-5 w-5"
                          viewBox="0 0 24 24"
                        >
                          <circle
                            className="opacity-25"
                            cx="12"
                            cy="12"
                            r="10"
                            stroke="currentColor"
                            strokeWidth="4"
                            fill="none"
                          />
                          <path
                            className="opacity-75"
                            fill="currentColor"
                            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                          />
                        </svg>
                        Authenticating...
                      </span>
                    ) : (
                      <span className="flex items-center gap-2">
                        Sign In Securely
                        <ArrowRight className="h-5 w-5" />
                      </span>
                    )}
                  </Button>
                </form>
              </>
            )}

            {/* Security Notice */}
            {!requiresMFA && (
              <div className="mt-8 p-4 rounded-xl bg-[#062363]/10 border border-[#062363]/20">
                <div className="flex items-start gap-3">
                  <AlertCircle className="h-5 w-5 text-red-400 mt-0.5" />
                  <div>
                    <p className="text-sm text-gray-300">
                      <strong className="text-white">Security Notice:</strong>{" "}
                      Three failed password or authenticator attempts lock
                      sign-in for 24 hours.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {!requiresMFA && (
              <div className="mt-6 text-center text-sm">
                <Link
                  href="/find-cooperative"
                  className="text-gray-400 hover:text-[#00B9F2]"
                >
                  Find your cooperative portal
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-6 text-center">
          <p className="text-sm text-gray-500">
            Protected by{" "}
            <span className="text-white font-semibold">256-bit encryption</span>{" "}
            and{" "}
            <span className="text-white font-semibold">
              multi-factor authentication
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
