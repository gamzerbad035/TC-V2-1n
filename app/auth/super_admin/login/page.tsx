"use client";

import React from "react";
import {
  requestSignInLocation,
  pendingSignInLocation,
  clearSignInLocation,
} from "@/lib/request-sign-in-location";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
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
  CheckCircle2,
  Smartphone,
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
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  // MFA state
  const [requiresMFA, setRequiresMFA] = useState(false);
  const [mfaCode, setMfaCode] = useState("");
  const [factorId, setFactorId] = useState("");
  const [challengeId, setChallengeId] = useState("");
  const [qrCode, setQrCode] = useState("");

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");
    setIsLoading(true);

    if (!email || !password) {
      toast.error("Please fill in all fields");
      setIsLoading(false);
      return;
    }

    try {
      const signInLocation = await requestSignInLocation();
      const response = await fetch("/api/super_admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, signInLocation }),
      });

      const data = await response.json();

      if (!response.ok) {
        setErrorMessage(data.error || "Login failed");
        toast.error(data.error || "Login failed");
        setIsLoading(false);
        return;
      }

      // Check if MFA is required
      if (data.requiresMFA) {
        setRequiresMFA(true);
        setFactorId(data.factorId);
        setChallengeId(data.challengeId);
        setQrCode(data.qrCode || "");
        toast.info("Enter the verification code", {
          description:
            "Please enter the 6-digit code from your authenticator app",
        });
        setIsLoading(false);
        return;
      }

      toast.success("Login successful!", {
        description: "Welcome to TrustCoop Super Admin Dashboard",
        icon: <CheckCircle2 className="h-4 w-4 text-green-500" />,
      });

      // Redirect to super admin dashboard
      clearSignInLocation();
      window.location.href = "/auth/super_admin";
    } catch (error) {
      console.error("Login error:", error);
      setErrorMessage("An error occurred. Please try again.");
      toast.error("An error occurred. Please try again.");
      setIsLoading(false);
    }
  };

  const handleMFAVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");
    setIsLoading(true);

    if (!mfaCode || mfaCode.length !== 6) {
      toast.error("Please enter a valid 6-digit code");
      setIsLoading(false);
      return;
    }

    try {
      const response = await fetch("/api/super_admin/verify-mfa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          signInLocation: pendingSignInLocation(),
          factorId,
          challengeId,
          code: mfaCode,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setErrorMessage(data.error || "Invalid verification code");
        toast.error(data.error || "Invalid verification code");
        setIsLoading(false);
        return;
      }

      toast.success("Verification successful!", {
        description: "Redirecting to dashboard...",
        icon: <CheckCircle2 className="h-4 w-4 text-green-500" />,
      });

      clearSignInLocation();
      window.location.href = "/auth/super_admin";
    } catch (error) {
      console.error("MFA verification error:", error);
      setErrorMessage("Verification failed. Please try again.");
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
            <p className="mb-4 text-xs leading-5 text-muted-foreground">
              Signing in requests optional approximate location for
              administrator security logs. You can decline and still sign in. IP
              information is recorded separately.
            </p>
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
              <Label htmlFor="mfa-code">Authenticator code</Label>
              <Input
                id="mfa-code"
                value={mfaCode}
                onChange={(e) =>
                  setMfaCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                minLength={6}
                maxLength={6}
              />
              <Button disabled={isLoading} className="w-full">
                {isLoading ? "Verifying…" : "Verify and continue"}
              </Button>
              <Button
                type="button"
                variant="ghost"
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
        <div className="absolute inset-0 bg-gradient-to-br from-[#000080]/20 via-[#0a0f1c] to-[#4c0519]/20" />
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-[#000080]/10 rounded-full blur-3xl animate-pulse" />
        <div
          className="absolute bottom-1/4 right-1/4 w-80 h-80 bg-red-900/10 rounded-full blur-3xl animate-pulse"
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
                src="/trustcoop-logo.png"
                alt="TrustCoop"
                width={180}
                height={50}
                className="brightness-0 invert"
              />
            </Link>
          </div>

          {/* Main content */}
          <div className="flex-1 flex flex-col justify-center max-w-lg">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-red-900/10 border border-red-900/20 text-red-400 text-sm font-medium mb-6 w-fit">
              <Shield className="h-4 w-4" />
              Super Admin Portal
            </div>
            <h1 className="text-4xl xl:text-5xl font-bold text-white leading-tight mb-6">
              Platform{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#ef4444] to-[#dc2626]">
                Administration
              </span>
            </h1>
            <p className="text-lg text-gray-400 mb-12 leading-relaxed">
              Secure access to the TrustCoop platform administration dashboard.
              Manage cooperatives, subscriptions, and system-wide settings.
            </p>

            {/* Security Features */}
            <div className="space-y-4">
              <div className="flex items-center gap-4 p-4 rounded-xl bg-white/[0.03] border border-white/[0.06]">
                <div className="h-10 w-10 rounded-lg bg-[#000080]/20 flex items-center justify-center">
                  <Shield className="h-5 w-5 text-[#6366f1]" />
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
                <div className="h-10 w-10 rounded-lg bg-red-900/20 flex items-center justify-center">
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
              TrustCoop Platform v2.0 - Secure Administration Portal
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
              src="/trustcoop-logo.png"
              alt="TrustCoop"
              width={140}
              height={40}
              className="brightness-0 invert"
            />
          </Link>
        </div>

        <div className="flex-1 flex items-center justify-center p-6 lg:p-12">
          <div className="w-full max-w-md">
            {!requiresMFA ? (
              <>
                {/* Header */}
                <div className="mb-8">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-[#000080] to-red-900 flex items-center justify-center">
                      <Shield className="h-6 w-6 text-white" />
                    </div>
                    <div>
                      <h2 className="text-2xl font-bold text-white">
                        Super Admin
                      </h2>
                      <p className="text-sm text-gray-500">
                        Platform Administration
                      </p>
                    </div>
                  </div>
                  <p className="text-gray-400">
                    Sign in to access system administration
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
                  <p className="text-xs leading-5 text-slate-400">
                    Your browser will ask to share an approximate location for
                    administrator security logs. You can decline and still sign
                    in. IP information is recorded separately.
                  </p>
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
                        placeholder="admin@trustcoopapp.com"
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

                  <Button
                    type="submit"
                    disabled={isLoading}
                    className="w-full h-12 bg-gradient-to-r from-[#000080] to-red-900 hover:from-[#000060] hover:to-red-800 text-white font-semibold"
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
            ) : (
              <>
                {/* MFA Verification Form */}
                <Card className="border-white/10 bg-white/[0.03]">
                  <CardHeader>
                    <div className="flex items-center gap-3 mb-2">
                      <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-[#000080] to-[#6366f1] flex items-center justify-center">
                        <Smartphone className="h-6 w-6 text-white" />
                      </div>
                      <div>
                        <CardTitle className="text-white">
                          Two-Factor Authentication
                        </CardTitle>
                        <CardDescription className="text-gray-400">
                          Enter your verification code
                        </CardDescription>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    {errorMessage && (
                      <Alert className="mb-4 bg-red-500/10 border-red-500/20 text-red-400">
                        <AlertCircle className="h-4 w-4" />
                        <AlertDescription className="ml-2">
                          {errorMessage}
                        </AlertDescription>
                      </Alert>
                    )}

                    <form
                      onSubmit={handleMFAVerification}
                      className="space-y-4"
                    >
                      <div className="space-y-2">
                        <Label htmlFor="mfaCode" className="text-gray-300">
                          6-Digit Verification Code
                        </Label>
                        <Input
                          id="mfaCode"
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          maxLength={6}
                          placeholder="000000"
                          value={mfaCode}
                          onChange={(e) =>
                            setMfaCode(e.target.value.replace(/\D/g, ""))
                          }
                          required
                          autoFocus
                          className="h-14 text-center text-2xl tracking-widest font-mono bg-white/[0.05] border-white/10 text-white placeholder:text-gray-500 focus:border-[#6366f1] focus:ring-[#6366f1]/20"
                        />
                        <p className="text-xs text-gray-500">
                          Check your authenticator app or email
                        </p>
                      </div>

                      <Button
                        type="submit"
                        disabled={isLoading || mfaCode.length !== 6}
                        className="w-full h-12 bg-gradient-to-r from-[#000080] to-[#6366f1] hover:from-[#000060] hover:to-[#4f46e5] text-white font-semibold"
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
                            Verifying...
                          </span>
                        ) : (
                          <span className="flex items-center gap-2">
                            Verify & Continue
                            <CheckCircle2 className="h-5 w-5" />
                          </span>
                        )}
                      </Button>

                      <Button
                        type="button"
                        variant="ghost"
                        className="w-full text-gray-400 hover:text-white"
                        onClick={() => {
                          setRequiresMFA(false);
                          setMfaCode("");
                          setChallengeId("");
                        }}
                      >
                        ← Back to login
                      </Button>
                    </form>
                  </CardContent>
                </Card>
              </>
            )}

            {/* Security Notice */}
            {!requiresMFA && (
              <div className="mt-8 p-4 rounded-xl bg-red-900/10 border border-red-900/20">
                <div className="flex items-start gap-3">
                  <AlertCircle className="h-5 w-5 text-red-400 mt-0.5" />
                  <div>
                    <p className="text-sm text-gray-300">
                      <strong className="text-white">Security Notice:</strong>{" "}
                      All login attempts are logged and monitored. Unauthorized
                      access attempts will be investigated.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Other login options */}
            {!requiresMFA && (
              <div className="mt-6 flex items-center justify-center gap-4 text-sm">
                <Link
                  href="/staff/login"
                  className="text-gray-400 hover:text-[#6366f1] transition-colors"
                >
                  Staff Login
                </Link>
                <span className="text-gray-600">|</span>
                <Link
                  href="/member/login"
                  className="text-gray-400 hover:text-[#6366f1] transition-colors"
                >
                  Member Login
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
