"use client";
import { useCooperativePortal } from "@/components/auth/portal-host";
import { useTurnstile } from "@/components/auth/turnstile";

import type React from "react";
import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Loader2,
  Eye,
  EyeOff,
  Mail,
  Lock,
  Phone,
  CheckCircle2,
  ArrowRight,
  AlertCircle,
  User,
  Building2,
} from "lucide-react";
import { AuthLayout } from "@/components/auth/auth-layout";
import { validatePassword } from "@/lib/utils/validation";
import { toast } from "sonner";

function MemberSignupContent() {
  const bot = useTurnstile("signup");
  const router = useRouter();
  const searchParams = useSearchParams();
  const [loading, setLoading] = useState(false);
  const [verifying, setVerifying] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [createdMemberId, setCreatedMemberId] = useState("");
  const [verificationSent, setVerificationSent] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [cooperative, setCooperative] = useState<{
    id: string;
    name: string;
    slug: string;
    cooperative_id: string;
    member_registration_id: string;
  } | null>(null);
  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    password: "",
    confirmPassword: "",
  });

  // Get registration ID from URL params
  const portal = useCooperativePortal();
  const registrationIdParam =
    searchParams.get("reg_id") ||
    searchParams.get("registration_id") ||
    searchParams.get("coop") || portal?.registrationId;

  useEffect(() => {
    const verifyCooperative = async () => {
      if (!registrationIdParam) {
        setVerifying(false);
        setError(
          "Invalid signup link. Please contact your cooperative administrator for a valid registration link. (No registration ID in URL)",
        );
        console.error("[v0] No registration ID in URL", {
          url: typeof window !== "undefined" ? window.location.href : "N/A",
        });
        return;
      }

      try {
        console.log(
          "[v0] Starting cooperative verification with registration ID:",
          registrationIdParam,
        );
        const normalizedId = registrationIdParam.trim();
        const apiUrl = `/api/cooperative/verify?registration_id=${encodeURIComponent(normalizedId)}`;
        console.log("[v0] API URL:", apiUrl);

        const res = await fetch(apiUrl);
        const data = await res.json();

        console.log("[v0] Verification response received", {
          status: res.status,
          success: data.success,
          hasOrg: !!data.organization,
          error: data.error,
          debugInfo: data.debugInfo,
        });

        if (!res.ok) {
          const errorMessage = data.error || "Failed to verify registration";
          const debugHint = data.debugInfo?.hint
            ? ` - ${data.debugInfo.hint}`
            : "";
          const fullError = `${errorMessage}${debugHint}`;
          setError(fullError);
          console.error("[v0] Verification failed", {
            status: res.status,
            error: data.error,
            debugInfo: data.debugInfo,
            fullError,
          });
          setVerifying(false);
          return;
        }

        if (!data.organization) {
          setError(
            "Organization not found. Please verify your registration link.",
          );
          console.error("[v0] No organization in response", data);
          setVerifying(false);
          return;
        }

        console.log("[v0] Organization verified successfully", {
          orgName: data.organization.name,
          orgId: data.organization.id,
          regId: data.organization.member_registration_id,
        });
        setCooperative(data.organization);
      } catch (err) {
        const errorMsg = err instanceof Error ? err.message : "Unknown error";
        setError(`Failed to verify cooperative: ${errorMsg}`);
        console.error("[v0] Verification error:", err);
      } finally {
        setVerifying(false);
      }
    };

    verifyCooperative();
  }, [registrationIdParam]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (formData.password !== formData.confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    // Validate strong password
    const passwordValidation = validatePassword(formData.password);
    if (!passwordValidation.isValid) {
      setError(passwordValidation.error || "Invalid password");
      return;
    }

    setLoading(true);

    try {
      const res = await fetch("/api/member/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          turnstileToken: bot.token,
          organizationId: cooperative?.id,
          registrationId:
            cooperative?.member_registration_id || registrationIdParam,
          firstName: formData.firstName.trim(),
          lastName: formData.lastName.trim(),
          email: formData.email.trim().toLowerCase(),
          phone: formData.phone.trim(),
          password: formData.password,
        }),
      });

      const data = await res.json();
      bot.reset();

      if (!res.ok) {
        setError(data.error || "Registration failed");
        setLoading(false);
        return;
      }

      toast.success("Registration successful!", {
        description:
          "Your account has been created. Verify your email, then wait for cooperative approval.",
        icon: <CheckCircle2 className="h-4 w-4 text-green-500" />,
      });

      setSuccess(true);
      setCreatedMemberId(data.memberId);
      setVerificationSent(data.verificationEmailSent !== false);
    } catch (err) {
      bot.reset();
      setError("An error occurred. Please try again.");
      setLoading(false);
    }
  };

  if (verifying) {
    return (
      <AuthLayout
        title="Verifying..."
        subtitle="Please wait while we verify your registration link"
      >
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-[#000080]" />
        </div>
      </AuthLayout>
    );
  }

  if (!cooperative && !verifying) {
    return (
      <AuthLayout
        title="Invalid Link"
        subtitle="Unable to process your registration"
        showFeatures={false}
      >
        <div className="text-center py-8">
          <div className="mx-auto w-20 h-20 bg-red-500/20 rounded-full flex items-center justify-center mb-6">
            <AlertCircle className="h-10 w-10 text-red-400" />
          </div>
          <h3 className="text-xl font-semibold text-white mb-3">
            Registration Link Invalid
          </h3>
          <p className="text-gray-400 mb-8">
            {error ||
              "This registration link is invalid or has expired. Please contact your cooperative administrator for a valid registration link."}
          </p>
          <Button
            asChild
            className="w-full h-12 bg-[#000080] hover:bg-[#000060] text-white font-semibold"
          >
            <Link href="/member/login">
              Go to Login
              <ArrowRight className="ml-2 h-5 w-5" />
            </Link>
          </Button>
        </div>
      </AuthLayout>
    );
  }

  if (success)
    return (
      <AuthLayout
        title="Registration received"
        subtitle="Verify your email and wait for approval"
      >
        <p className="text-gray-300">
          Your Member ID:{" "}
          <strong className="font-mono text-white">{createdMemberId}</strong>
        </p>
        <p className="mt-4 text-gray-300">
          {verificationSent
            ? "Open the verification link in your email. Your cooperative must also approve your membership before you can sign in."
            : "Your account was created but the verification email could not be sent. Use your Member ID and email on the login page to request a new verification link."}
        </p>
        <Button asChild className="mt-6 w-full">
          <Link href="/member/login">Continue to login</Link>
        </Button>
      </AuthLayout>
    );
  return (
    <AuthLayout
      title="Create Your Account"
      subtitle={`Join ${cooperative?.name}`}
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <Alert className="bg-red-500/10 border-red-500/30 text-red-200">
            <AlertCircle className="h-4 w-4 text-red-400" />
            <AlertDescription className="ml-2">{error}</AlertDescription>
          </Alert>
        )}

        {cooperative && (
          <div className="p-4 bg-[#000080]/10 border border-[#000080]/30 rounded-xl mb-2">
            <div className="flex items-center gap-3">
              <Building2 className="h-5 w-5 text-[#4169E1]" />
              <div>
                <p className="font-semibold text-[#4169E1]">
                  {cooperative.name}
                </p>
                <p className="text-sm text-[#4169E1]/70">Member Registration</p>
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label
              htmlFor="firstName"
              className="text-gray-300 flex items-center gap-2"
            >
              <User className="h-4 w-4 text-gray-500" />
              First Name
            </Label>
            <Input
              id="firstName"
              placeholder="John"
              value={formData.firstName}
              onChange={(e) =>
                setFormData({ ...formData, firstName: e.target.value })
              }
              required
              className="bg-white/5 border-white/10 text-white placeholder:text-gray-500 focus:border-[#000080] focus:ring-[#000080]/20 h-12"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="lastName" className="text-gray-300">
              Last Name
            </Label>
            <Input
              id="lastName"
              placeholder="Doe"
              value={formData.lastName}
              onChange={(e) =>
                setFormData({ ...formData, lastName: e.target.value })
              }
              required
              className="bg-white/5 border-white/10 text-white placeholder:text-gray-500 focus:border-[#000080] focus:ring-[#000080]/20 h-12"
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label
            htmlFor="email"
            className="text-gray-300 flex items-center gap-2"
          >
            <Mail className="h-4 w-4 text-gray-500" />
            Email Address
          </Label>
          <Input
            id="email"
            type="email"
            placeholder="your@email.com"
            value={formData.email}
            onChange={(e) =>
              setFormData({ ...formData, email: e.target.value })
            }
            required
            className="bg-white/5 border-white/10 text-white placeholder:text-gray-500 focus:border-[#000080] focus:ring-[#000080]/20 h-12"
          />
        </div>

        <div className="space-y-2">
          <Label
            htmlFor="phone"
            className="text-gray-300 flex items-center gap-2"
          >
            <Phone className="h-4 w-4 text-gray-500" />
            Phone Number
          </Label>
          <Input
            id="phone"
            type="tel"
            placeholder="08012345678"
            value={formData.phone}
            onChange={(e) =>
              setFormData({ ...formData, phone: e.target.value })
            }
            required
            className="bg-white/5 border-white/10 text-white placeholder:text-gray-500 focus:border-[#000080] focus:ring-[#000080]/20 h-12"
          />
        </div>

        <div className="space-y-2">
          <Label
            htmlFor="password"
            className="text-gray-300 flex items-center gap-2"
          >
            <Lock className="h-4 w-4 text-gray-500" />
            Password
          </Label>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              placeholder="Min 8 characters with uppercase, lowercase, and number"
              value={formData.password}
              onChange={(e) =>
                setFormData({ ...formData, password: e.target.value })
              }
              required
              className="bg-white/5 border-white/10 text-white placeholder:text-gray-500 focus:border-[#000080] focus:ring-[#000080]/20 h-12 pr-12"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300"
            >
              {showPassword ? (
                <EyeOff className="h-5 w-5" />
              ) : (
                <Eye className="h-5 w-5" />
              )}
            </button>
          </div>
          <p className="text-xs text-gray-500">
            Must be at least 8 characters with uppercase, lowercase, and a
            number
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="confirmPassword" className="text-gray-300">
            Confirm Password
          </Label>
          <Input
            id="confirmPassword"
            type="password"
            placeholder="Re-enter password"
            value={formData.confirmPassword}
            onChange={(e) =>
              setFormData({ ...formData, confirmPassword: e.target.value })
            }
            required
            className="bg-white/5 border-white/10 text-white placeholder:text-gray-500 focus:border-[#000080] focus:ring-[#000080]/20 h-12"
          />
        </div>

        {bot.field}
        <Button
          type="submit"
          disabled={loading || !bot.ready}
          className="w-full h-12 bg-[#000080] hover:bg-[#000060] text-white font-semibold"
        >
          {loading ? (
            <>
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              Creating Account...
            </>
          ) : (
            "Create Account"
          )}
        </Button>
      </form>

      <div className="mt-8 text-center">
        <p className="text-gray-400">
          Already have an account?{" "}
          <Link
            href="/member/login"
            className="text-[#4169E1] hover:text-[#6495ED] font-medium"
          >
            Sign in here
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
}

export default function MemberSignupPage() {
  return (
    <Suspense
      fallback={
        <AuthLayout title="Loading..." subtitle="Please wait">
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-[#000080]" />
          </div>
        </AuthLayout>
      }
    >
      <MemberSignupContent />
    </Suspense>
  );
}
