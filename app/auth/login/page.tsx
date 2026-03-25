"use client"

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
      const { error: signInError, data } = await supabase.auth.signInWithPassword({
        email,
        password,
      })

      if (signInError) throw new Error("Invalid email or password")
      if (!data.user) throw new Error("Login failed")

      const { data: superAdmin } = await supabase
        .from("super_admins")
        .select("*")
        .eq("user_id", data.user.id)
        .maybeSingle()

      if (superAdmin) {
        toast.success("Login successful!", {
          description: "Welcome back, Super Admin!",
          icon: <CheckCircle2 className="h-4 w-4 text-green-500" />,
        })
        router.push("/auth/super_admin")
        router.refresh()
        return
      }

      const { data: orgAdmin } = await supabase
        .from("organization_admins")
        .select("*")
        .eq("user_id", data.user.id)
        .maybeSingle()

      if (orgAdmin) {
        const { data: org } = await supabase
          .from("organizations")
          .select("*")
          .eq("id", orgAdmin.organization_id)
          .single()

        if (org && (org.status === "active" || org.status === "approved")) {
          toast.success("Login successful!", {
            description: `Welcome back to ${org.name}!`,
            icon: <CheckCircle2 className="h-4 w-4 text-green-500" />,
          })
          router.push("/auth/cooperative")
          router.refresh()
          return
        }

        if (org?.status === "pending") {
          await supabase.auth.signOut()
          setPendingStatus({
            type: "pending",
            message:
              "Your cooperative registration is pending approval. Please wait for TrustCoop admin to review your application.",
          })
          return
        }

        if (org?.status === "rejected") {
          await supabase.auth.signOut()
          setPendingStatus({
            type: "rejected",
            message: "Your cooperative registration was rejected.",
            reason: org.rejection_reason || "Please contact support for more information.",
          })
          return
        }
      }

      const { data: coopUser } = await supabase
        .from("cooperative_users")
        .select("*")
        .eq("user_id", data.user.id)
        .maybeSingle()

      if (coopUser) {
        const { data: org } = await supabase
          .from("organizations")
          .select("*")
          .eq("id", coopUser.organization_id)
          .single()

        if (org && (org.status === "active" || org.status === "approved")) {
          toast.success("Login successful!", {
            description: `Welcome back to ${org.name}!`,
            icon: <CheckCircle2 className="h-4 w-4 text-green-500" />,
          })
          const roleRedirects: Record<string, string> = {
            admin: `/auth/cooperative`,
            loan_officer: `/staff/loan-management`,
            auditor: `/staff/audit`,
          }
          router.push(roleRedirects[coopUser.role] || "/auth/cooperative")
          router.refresh()
          return
        }
      }

      await supabase.auth.signOut()
      throw new Error("No account found. Please register or contact your administrator.")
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
      // First, look up the organization by cooperative ID to get the admin email
      const { data: orgs } = await supabase
        .from("organizations")
        .select("*, organization_admins(email, is_primary)")
        .or(`cooperative_id.eq.${cooperativeId.toUpperCase()},slug.eq.${cooperativeId.toLowerCase()}`)

      const org = orgs?.[0]
      if (!org) {
        throw new Error("Invalid Cooperative ID. Please check and try again.")
      }

      // Get the primary admin email
      const primaryAdmin = org.organization_admins?.find((a: { is_primary: boolean }) => a.is_primary)
      const adminEmail = primaryAdmin?.email || org.email
      
      if (!adminEmail) {
        throw new Error("No admin account found for this cooperative. Contact support.")
      }

      // Now authenticate with the admin email and provided password
      const { error: signInError, data: authData } = await supabase.auth.signInWithPassword({
        email: adminEmail,
        password,
      })

      if (signInError) throw new Error("Invalid password. Please try again.")
      if (!authData.user) throw new Error("Authentication failed")

      if (org.status !== "active" && org.status !== "approved") {
        await supabase.auth.signOut()
        if (org.status === "pending") {
          setPendingStatus({
            type: "pending",
            message: "Your cooperative registration is pending approval.",
          })
          return
        }
        if (org.status === "rejected") {
          setPendingStatus({
            type: "rejected",
            message: "Your cooperative registration was rejected.",
            reason: org.rejection_reason,
          })
          return
        }
        throw new Error(`Cooperative status: ${org.status}`)
      }

      toast.success("Login successful!", {
        description: `Welcome back to ${org.name}!`,
        icon: <CheckCircle2 className="h-4 w-4 text-green-500" />,
      })

      router.push("/auth/cooperative")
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

      <div className="mt-4 text-center">
        <Link href="/member/login" className="text-sm text-gray-500 hover:text-gray-400">
          Looking for member login?
        </Link>
      </div>
    </AuthLayout>
  )
}
