"use client"
import { ResendMemberVerification } from "@/components/auth/resend-member-verification"

import type React from "react"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { AlertCircle, Clock, XCircle, Loader2, Eye, EyeOff, Mail, Lock, Building2, CheckCircle2 } from "lucide-react"
import { AuthLayout } from "@/components/auth/auth-layout"
import { toast } from "sonner"

export default function LoginPage() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [cooperativeId, setCooperativeId] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [showPassword, setShowPassword] = useState(false)
  const [pendingStatus, setPendingStatus] = useState<{
    type: "pending" | "rejected"
    message: string
    reason?: string
  } | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [loginMethod, setLoginMethod] = useState<"password" | "coop-id">("password")
  const router = useRouter()

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    const supabase = createClient()
    setIsLoading(true)
    setError(null)
    setPendingStatus(null)

    try {
      // Step 1: Authenticate with Supabase
      const { error: signInError, data } = await supabase.auth.signInWithPassword({ email, password })
      if (signInError) throw new Error(signInError.code === "email_not_confirmed" ? "Verify your email before signing in. You can request a new link below." : "Invalid email or password. Please try again.")
      if (!data.user) throw new Error("Login failed. Please try again.")

      // Step 2: Resolve role server-side (uses admin client, bypasses RLS)
      const res = await fetch("/api/auth/resolve-role", { method: "POST" })
      const result = await res.json()

      if (!res.ok) {
        if (result.type === "pending") {
          setPendingStatus({ type: "pending", message: result.message })
          return
        }
        if (result.type === "rejected") {
          setPendingStatus({ type: "rejected", message: result.message, reason: result.reason })
          return
        }
        throw new Error(result.error || "No account found. Please register or contact your administrator.")
      }

      toast.success("Login successful!", {
        description: `Welcome back${result.orgName ? ` to ${result.orgName}` : ""}!`,
        icon: <CheckCircle2 className="h-4 w-4 text-green-500" />,
      })
      router.push(result.redirectTo)
      router.refresh()
    } catch (error: unknown) {
      setError(error instanceof Error ? error.message : "Login failed")
    } finally {
      setIsLoading(false)
    }
  }

  const handleCoopIdLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    const supabase = createClient()
    setIsLoading(true)
    setError(null)
    setPendingStatus(null)

    try {
      // Step 1: Resolve the admin email for this cooperative ID via the server
      // (uses admin client so it always works regardless of RLS)
      const lookupRes = await fetch(
        `/api/auth/lookup-coop?id=${encodeURIComponent(cooperativeId.toUpperCase())}`,
      )
      const lookupData = await lookupRes.json()

      if (!lookupRes.ok || !lookupData.adminEmail) {
        throw new Error(lookupData.error || "Invalid Cooperative ID. Please check and try again.")
      }

      // Step 2: Authenticate with the resolved email
      const { error: signInError, data: authData } = await supabase.auth.signInWithPassword({
        email: lookupData.adminEmail,
        password,
      })

      if (signInError) throw new Error("Invalid password. Please try again.")
      if (!authData.user) throw new Error("Authentication failed.")

      // Step 3: Resolve role (same server-side route as email login)
      const res = await fetch("/api/auth/resolve-role", { method: "POST" })
      const result = await res.json()

      if (!res.ok) {
        if (result.type === "pending") {
          setPendingStatus({ type: "pending", message: result.message })
          return
        }
        if (result.type === "rejected") {
          setPendingStatus({ type: "rejected", message: result.message, reason: result.reason })
          return
        }
        throw new Error(result.error || "Login failed. Please contact your administrator.")
      }

      toast.success("Login successful!", {
        description: `Welcome back to ${result.orgName || lookupData.orgName}!`,
        icon: <CheckCircle2 className="h-4 w-4 text-green-500" />,
      })
      router.push(result.redirectTo)
      router.refresh()
    } catch (error: unknown) {
      setError(error instanceof Error ? error.message : "Login failed")
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <AuthLayout title="Welcome back" subtitle="Sign in to your TrustCoop account">
      {pendingStatus && (
        <Alert
          className={`mb-6 border ${
            pendingStatus.type === "pending"
              ? "bg-yellow-500/10 border-yellow-500/30 text-yellow-200"
              : "bg-red-500/10 border-red-500/30 text-red-200"
          }`}
        >
          {pendingStatus.type === "pending" ? (
            <Clock className="h-4 w-4 text-yellow-400" />
          ) : (
            <XCircle className="h-4 w-4 text-red-400" />
          )}
          <AlertDescription className="ml-2">
            {pendingStatus.message}
            {pendingStatus.reason && <p className="mt-1 text-sm opacity-80">Reason: {pendingStatus.reason}</p>}
          </AlertDescription>
        </Alert>
      )}

      <Tabs value={loginMethod} onValueChange={(v) => setLoginMethod(v as "password" | "coop-id")} className="mb-6">
        <TabsList className="grid w-full grid-cols-2 bg-white/5 border border-white/10">
          <TabsTrigger
            value="password"
            className="data-[state=active]:bg-[#000080] data-[state=active]:text-white text-gray-400"
          >
            Email Login
          </TabsTrigger>
          <TabsTrigger
            value="coop-id"
            className="data-[state=active]:bg-[#000080] data-[state=active]:text-white text-gray-400"
          >
            Cooperative ID
          </TabsTrigger>
        </TabsList>

        <TabsContent value="password" className="mt-6">
          <form onSubmit={handlePasswordLogin} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="email" className="text-gray-300 flex items-center gap-2">
                <Mail className="h-4 w-4 text-gray-500" />
                Email Address
              </Label>
              <Input
                id="email"
                type="email"
                placeholder="admin@cooperative.com"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="bg-white/5 border-white/10 text-white placeholder:text-gray-500 focus:border-[#000080] focus:ring-[#000080]/20 h-12"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="password" className="text-gray-300 flex items-center gap-2">
                  <Lock className="h-4 w-4 text-gray-500" />
                  Password
                </Label>
                <Link href="/auth/forgot-password" className="text-sm text-indigo-400 hover:text-indigo-300">
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="bg-white/5 border-white/10 text-white placeholder:text-gray-500 focus:border-[#000080] focus:ring-[#000080]/20 h-12 pr-12"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300"
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </div>

            {error && (
              <Alert className="bg-red-500/10 border-red-500/30 text-red-200">
                <AlertCircle className="h-4 w-4 text-red-400" />
                <AlertDescription className="ml-2">{error}</AlertDescription>
              </Alert>
            )}

            <Button
              type="submit"
              disabled={isLoading}
              className="w-full h-12 bg-[#000080] hover:bg-[#000066] text-white font-semibold"
            >
              {isLoading ? (
                <>
                  <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                  Signing in...
                </>
              ) : (
                "Sign In"
              )}
            </Button>
          </form>
        </TabsContent>

        <TabsContent value="coop-id" className="mt-6">
          <form onSubmit={handleCoopIdLogin} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="cooperative-id" className="text-gray-300 flex items-center gap-2">
                <Building2 className="h-4 w-4 text-gray-500" />
                Cooperative ID
              </Label>
              <Input
                id="cooperative-id"
                type="text"
                placeholder="COOP12345678"
                required
                value={cooperativeId}
                onChange={(e) => setCooperativeId(e.target.value.toUpperCase())}
                className="bg-white/5 border-white/10 text-white placeholder:text-gray-500 focus:border-[#000080] focus:ring-[#000080]/20 h-12 font-mono"
              />
              <p className="text-xs text-gray-500">Your Cooperative ID was sent to you during registration</p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="coop-password" className="text-gray-300 flex items-center gap-2">
                  <Lock className="h-4 w-4 text-gray-500" />
                  Password
                </Label>
                <Link href="/auth/forgot-password" className="text-sm text-indigo-400 hover:text-indigo-300">
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Input
                  id="coop-password"
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="bg-white/5 border-white/10 text-white placeholder:text-gray-500 focus:border-[#000080] focus:ring-[#000080]/20 h-12 pr-12"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300"
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </div>

            {error && (
              <Alert className="bg-red-500/10 border-red-500/30 text-red-200">
                <AlertCircle className="h-4 w-4 text-red-400" />
                <AlertDescription className="ml-2">{error}</AlertDescription>
              </Alert>
            )}

            <Button
              type="submit"
              disabled={isLoading}
              className="w-full h-12 bg-[#000080] hover:bg-[#000066] text-white font-semibold"
            >
              {isLoading ? (
                <>
                  <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                  Signing in...
                </>
              ) : (
                "Sign In with Cooperative ID"
              )}
            </Button>
          </form>
        </TabsContent>
      </Tabs>

      <div className="mt-8 text-center">
        <p className="text-gray-400">
          New cooperative?{" "}
          <Link href="/auth/register-org" className="text-indigo-400 hover:text-indigo-300 font-medium">
            Register here
          </Link>
        </p>
      </div>

      <ResendMemberVerification admin />
    </AuthLayout>
  )
}

