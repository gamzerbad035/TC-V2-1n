"use client";
import { useTurnstile } from "@/components/auth/turnstile";
import { queueAuthNotice } from "@/lib/auth-feedback";
import { requestSignInLocation } from "@/lib/request-sign-in-location";
import { ResendMemberVerification } from "@/components/auth/resend-member-verification";

import type React from "react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Loader2,
  Eye,
  EyeOff,
  Mail,
  Lock,
  AlertCircle,
  IdCard,
} from "lucide-react";
import { AuthLayout } from "@/components/auth/auth-layout";

export default function MemberLoginPage() {
  const bot = useTurnstile("login");
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loginMethod, setLoginMethod] = useState<"email" | "memberId">("email");
  const [formData, setFormData] = useState({
    email: "",
    cooperativeId: "",
    memberId: "",
    password: "",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    // Validate based on login method
    if (loginMethod === "email" && !formData.email) {
      setError("Email address is required");
      setLoading(false);
      return;
    }
    if (loginMethod === "memberId" && !formData.memberId) {
      setError("Member ID is required");
      setLoading(false);
      return;
    }

    try {
      const signInLocation = await requestSignInLocation();
      const res = await fetch("/api/member/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          turnstileToken: bot.token,
          email:
            loginMethod === "email"
              ? formData.email.trim().toLowerCase()
              : undefined,
          memberId:
            loginMethod === "memberId"
              ? formData.memberId.trim().toUpperCase()
              : undefined,
          password: formData.password,
          cooperativeId: formData.cooperativeId,
          loginMethod,
          signInLocation,
        }),
      });

      const data = await res.json();
      bot.reset();

      if (!res.ok) {
        setError(data.error || "Login failed");
        setLoading(false);
        return;
      }

      if (data.requirePasswordChange) {
        queueAuthNotice("signed_in", "/member/change-password");
        router.push("/member/change-password");
        return;
      }

      if (data.requireProfileCompletion) {
        queueAuthNotice("signed_in", "/member/complete-profile");
        router.push("/member/complete-profile");
        return;
      }

      queueAuthNotice("signed_in", "/member/dashboard");
      window.location.href = "/member/dashboard";
    } catch (err) {
      bot.reset();
      setError("An error occurred. Please try again.");
      setLoading(false);
    }
  };

  const handleTabChange = (value: string) => {
    setLoginMethod(value as "email" | "memberId");
    setError("");
  };

  return (
    <AuthLayout
      title="Member Login"
      subtitle="Access your cooperative membership account"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <Alert className="bg-red-500/10 border-red-500/30 text-red-200">
            <AlertCircle className="h-4 w-4 text-red-400" />
            <AlertDescription className="ml-2">{error}</AlertDescription>
          </Alert>
        )}

        <Tabs
          value={loginMethod}
          onValueChange={handleTabChange}
          className="w-full"
        >
          <TabsList className="grid w-full grid-cols-2 bg-white/5 border border-white/10">
            <TabsTrigger
              value="email"
              className="data-[state=active]:bg-[#000080] data-[state=active]:text-white text-gray-400"
            >
              <Mail className="h-4 w-4 mr-2" />
              Email
            </TabsTrigger>
            <TabsTrigger
              value="memberId"
              className="data-[state=active]:bg-[#000080] data-[state=active]:text-white text-gray-400"
            >
              <IdCard className="h-4 w-4 mr-2" />
              Member ID
            </TabsTrigger>
          </TabsList>

          <TabsContent value="email" className="mt-4 space-y-2">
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
              className="bg-white/5 border-white/10 text-white placeholder:text-gray-500 focus:border-[#000080] focus:ring-[#000080]/20 h-12"
            />
            <Label htmlFor="login-cooperative">Cooperative ID (optional)</Label>
            <Input
              id="login-cooperative"
              value={formData.cooperativeId}
              onChange={(e) =>
                setFormData({ ...formData, cooperativeId: e.target.value })
              }
              placeholder="Use if you belong to multiple cooperatives"
              className="bg-white/5 text-white border-white/10"
            />
            <p className="text-xs text-gray-500">
              Enter the email address registered with your cooperative
            </p>
          </TabsContent>

          <TabsContent value="memberId" className="mt-4 space-y-2">
            <Label
              htmlFor="memberId"
              className="text-gray-300 flex items-center gap-2"
            >
              <IdCard className="h-4 w-4 text-gray-500" />
              Member ID
            </Label>
            <Input
              id="memberId"
              placeholder="e.g., MEM123ABC"
              value={formData.memberId}
              onChange={(e) =>
                setFormData({ ...formData, memberId: e.target.value })
              }
              className="bg-white/5 border-white/10 text-white placeholder:text-gray-500 focus:border-[#000080] focus:ring-[#000080]/20 h-12 uppercase"
            />
            <p className="text-xs text-gray-500">
              Your unique member identification number
            </p>
          </TabsContent>
        </Tabs>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label
              htmlFor="password"
              className="text-gray-300 flex items-center gap-2"
            >
              <Lock className="h-4 w-4 text-gray-500" />
              Password
            </Label>
            <Link
              href="/member/forgot-password"
              className="text-sm text-[#4169E1] hover:text-[#6495ED]"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              placeholder="Enter your password"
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
              Signing in...
            </>
          ) : (
            "Sign In"
          )}
        </Button>
      </form>

      <div className="mt-8 text-center">
        <p className="text-gray-400 text-sm">
          Contact your cooperative administrator if you need help accessing your
          account.
        </p>
      </div>
      <ResendMemberVerification />
    </AuthLayout>
  );
}
