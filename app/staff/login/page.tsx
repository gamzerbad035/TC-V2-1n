"use client"

import type React from "react"
import { useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import Image from "next/image"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { Eye, EyeOff, AlertCircle, Building2, Mail, Lock, ArrowRight, HelpCircle, CheckCircle2 } from "lucide-react"
import { toast } from "sonner"
import { Alert, AlertDescription } from "@/components/ui/alert"

export default function StaffLoginPage() {
  const router = useRouter()
  const [cooperativeId, setCooperativeId] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [errorDetails, setErrorDetails] = useState<{ message?: string; hint?: string } | null>(null)

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorDetails(null)

    if (!cooperativeId || !email || !password) {
      toast.error("Please fill in all fields")
      return
    }

    setIsLoading(true)

    try {
      const response = await fetch("/api/staff/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cooperativeId, email, password }),
      })

      const data = await response.json()

      if (!response.ok) {
        setErrorDetails({
          message: data.message || data.error || "Login failed",
          hint: data.hint,
        })
        toast.error(data.error || "Login failed")
        setIsLoading(false)
        return
      }

      toast.success("Login successful!", {
        description: `Welcome back! Redirecting to your dashboard...`,
        icon: <CheckCircle2 className="h-4 w-4 text-green-500" />,
      })

      router.push("/staff/dashboard")
      router.refresh()

      // Fallback to ensure redirect happens
      setTimeout(() => {
        window.location.href = "/staff/dashboard"
      }, 500)
    } catch (error: any) {
      console.error("Login error:", error)
      toast.error("An error occurred. Please try again.")
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#0a0f1c] flex">
      {/* Left Panel - Branding */}
      <div className="hidden lg:flex lg:w-1/2 xl:w-[55%] relative overflow-hidden">
        {/* Background gradient effects - Updated to navy blue theme */}
        <div className="absolute inset-0 bg-gradient-to-br from-[#000080]/20 via-[#0a0f1c] to-[#1a0c5b]/20" />
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-[#000080]/10 rounded-full blur-3xl animate-pulse" />
        <div
          className="absolute bottom-1/4 right-1/4 w-80 h-80 bg-[#1a0c5b]/10 rounded-full blur-3xl animate-pulse"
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
          {/* Logo - Updated to TrustCoop */}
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
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#000080]/10 border border-[#000080]/20 text-[#6366f1] text-sm font-medium mb-6 w-fit">
              <Building2 className="h-4 w-4" />
              Staff Portal
            </div>
            <h1 className="text-4xl xl:text-5xl font-bold text-white leading-tight mb-6">
              Access your{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#6366f1] to-[#818cf8]">
                staff dashboard
              </span>
            </h1>
            <p className="text-lg text-gray-400 mb-12 leading-relaxed">
              Login with your cooperative ID and credentials to manage loans, process applications, and serve your
              cooperative members efficiently.
            </p>

            {/* Features - Updated colors to navy theme */}
            <div className="space-y-4">
              <div className="flex items-center gap-4 p-4 rounded-xl bg-white/[0.03] border border-white/[0.06]">
                <div className="h-10 w-10 rounded-lg bg-[#000080]/20 flex items-center justify-center">
                  <Building2 className="h-5 w-5 text-[#6366f1]" />
                </div>
                <div>
                  <h3 className="text-white font-semibold">All Staff Roles</h3>
                  <p className="text-sm text-gray-500">Loan Officer, Auditor, Admin - One portal</p>
                </div>
              </div>
              <div className="flex items-center gap-4 p-4 rounded-xl bg-white/[0.03] border border-white/[0.06]">
                <div className="h-10 w-10 rounded-lg bg-[#1a0c5b]/20 flex items-center justify-center">
                  <Lock className="h-5 w-5 text-[#818cf8]" />
                </div>
                <div>
                  <h3 className="text-white font-semibold">Role-Based Access</h3>
                  <p className="text-sm text-gray-500">Permissions based on your staff role</p>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom - Updated to TrustCoop */}
          <div className="pt-8 border-t border-white/[0.06]">
            <p className="text-sm text-gray-500">Powered by TrustCoop - The complete cooperative management platform</p>
          </div>
        </div>
      </div>

      {/* Right Panel - Form */}
      <div className="flex-1 flex flex-col lg:w-1/2 xl:w-[45%]">
        {/* Mobile logo - Updated to TrustCoop */}
        <div className="lg:hidden p-6">
          <Link href="/">
            <Image src="/trustcoop-logo.png" alt="TrustCoop" width={140} height={40} className="brightness-0 invert" />
          </Link>
        </div>

        <div className="flex-1 flex items-center justify-center p-6 lg:p-12">
          <div className="w-full max-w-md">
            {/* Header */}
            <div className="mb-8">
              <h2 className="text-2xl lg:text-3xl font-bold text-white mb-2">Staff Login</h2>
              <p className="text-gray-400">Enter your cooperative ID and credentials</p>
            </div>

            {errorDetails && (
              <Alert className="mb-6 bg-red-500/10 border-red-500/20 text-red-400">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription className="ml-2">
                  <p className="font-semibold">{errorDetails.message}</p>
                  {errorDetails.hint && <p className="mt-1 text-sm opacity-80">{errorDetails.hint}</p>}
                </AlertDescription>
              </Alert>
            )}

            <form onSubmit={handleLogin} className="space-y-5">
              {/* Cooperative ID */}
              <div className="space-y-2">
                <Label htmlFor="cooperativeId" className="text-gray-300">
                  Cooperative ID
                </Label>
                <div className="relative">
                  <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-500" />
                  <Input
                    id="cooperativeId"
                    type="text"
                    placeholder="e.g., COOP001"
                    value={cooperativeId}
                    onChange={(e) => setCooperativeId(e.target.value.toUpperCase())}
                    required
                    className="pl-10 h-12 bg-white/[0.05] border-white/10 text-white placeholder:text-gray-500 focus:border-[#6366f1] focus:ring-[#6366f1]/20 font-mono"
                  />
                </div>
                <p className="text-xs text-gray-500">Ask your cooperative admin for the ID</p>
              </div>

              {/* Email */}
              <div className="space-y-2">
                <Label htmlFor="email" className="text-gray-300">
                  Email Address
                </Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-500" />
                  <Input
                    id="email"
                    type="email"
                    placeholder="staff@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="pl-10 h-12 bg-white/[0.05] border-white/10 text-white placeholder:text-gray-500 focus:border-[#6366f1] focus:ring-[#6366f1]/20"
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
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className="pl-10 pr-10 h-12 bg-white/[0.05] border-white/10 text-white placeholder:text-gray-500 focus:border-[#6366f1] focus:ring-[#6366f1]/20"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute right-0 top-0 h-full px-3 text-gray-500 hover:text-white hover:bg-transparent"
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </Button>
                </div>
              </div>

              <Button
                type="submit"
                disabled={isLoading}
                className="w-full h-12 bg-gradient-to-r from-[#000080] to-[#1a0c5b] hover:from-[#000060] hover:to-[#150a4a] text-white font-semibold"
              >
                {isLoading ? (
                  <span className="flex items-center gap-2">
                    <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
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
                    Signing in...
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    Sign In
                    <ArrowRight className="h-5 w-5" />
                  </span>
                )}
              </Button>
            </form>

            {/* Help section */}
            <div className="mt-8 p-4 rounded-xl bg-white/[0.03] border border-white/[0.06]">
              <div className="flex items-start gap-3">
                <HelpCircle className="h-5 w-5 text-gray-500 mt-0.5" />
                <div>
                  <p className="text-sm text-gray-400">
                    <strong className="text-gray-300">Forgot password?</strong> Contact your cooperative administrator
                    to reset your password.
                  </p>
                </div>
              </div>
            </div>

            {/* Other login options - Updated link colors */}
            <div className="mt-6 flex items-center justify-center gap-4 text-sm">
              <Link href="/member/login" className="text-gray-400 hover:text-[#6366f1] transition-colors">
                Member Login
              </Link>
              <span className="text-gray-600">|</span>
              <Link href="/auth/login" className="text-gray-400 hover:text-[#6366f1] transition-colors">
                Cooperative Admin
              </Link>
            </div>
          </div>
        </div>

        {/* Footer - Updated link colors */}
        <div className="p-6 text-center">
          <p className="text-sm text-gray-500">
            By continuing, you agree to our{" "}
            <Link href="/terms" className="text-[#6366f1] hover:text-[#818cf8] transition-colors">
              Terms
            </Link>{" "}
            and{" "}
            <Link href="/privacy" className="text-[#6366f1] hover:text-[#818cf8] transition-colors">
              Privacy Policy
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
