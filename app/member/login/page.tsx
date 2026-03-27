"use client"

import type React from "react"
import { useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Loader2, Eye, EyeOff, Building2, Mail, Lock, AlertCircle, CheckCircle2 } from "lucide-react"
import { AuthLayout } from "@/components/auth/auth-layout"
import { toast } from "sonner"

export default function MemberLoginPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [formData, setFormData] = useState({
    cooperativeId: "",
    email: "",
    password: "",
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    setLoading(true)

    try {
      const res = await fetch("/api/member/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          cooperativeId: formData.cooperativeId.trim().toUpperCase(),
          email: formData.email.trim().toLowerCase(),
          password: formData.password,
        }),
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error || "Login failed")
        setLoading(false)
        return
      }

      toast.success("Login successful!", {
        description: "Welcome back! Redirecting to your dashboard...",
        icon: <CheckCircle2 className="h-4 w-4 text-green-500" />,
      })

      if (data.requirePasswordChange) {
        router.push("/member/change-password")
        return
      }

      if (data.requireProfileCompletion) {
        router.push("/member/complete-profile")
        return
      }

      window.location.href = "/member/dashboard"
    } catch (err) {
      setError("An error occurred. Please try again.")
      setLoading(false)
    }
  }

  return (
    <AuthLayout title="Member Login" subtitle="Access your cooperative membership account">
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <Alert className="bg-red-500/10 border-red-500/30 text-red-200">
            <AlertCircle className="h-4 w-4 text-red-400" />
            <AlertDescription className="ml-2">{error}</AlertDescription>
          </Alert>
        )}

        <div className="space-y-2">
          <Label htmlFor="cooperativeId" className="text-gray-300 flex items-center gap-2">
            <Building2 className="h-4 w-4 text-gray-500" />
            Cooperative ID
          </Label>
          <Input
            id="cooperativeId"
            placeholder="e.g., COOP001"
            value={formData.cooperativeId}
            onChange={(e) => setFormData({ ...formData, cooperativeId: e.target.value })}
            required
            className="bg-white/5 border-white/10 text-white placeholder:text-gray-500 focus:border-[#6366f1] focus:ring-[#6366f1]/20 h-12 uppercase"
          />
          <p className="text-xs text-gray-500">Your cooperative's unique identifier</p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="email" className="text-gray-300 flex items-center gap-2">
            <Mail className="h-4 w-4 text-gray-500" />
            Email Address
          </Label>
          <Input
            id="email"
            type="email"
            placeholder="your@email.com"
            value={formData.email}
            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
            required
            className="bg-white/5 border-white/10 text-white placeholder:text-gray-500 focus:border-[#6366f1] focus:ring-[#6366f1]/20 h-12"
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="password" className="text-gray-300 flex items-center gap-2">
              <Lock className="h-4 w-4 text-gray-500" />
              Password
            </Label>
            <Link href="/member/forgot-password" className="text-sm text-[#6366f1] hover:text-[#818cf8]">
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              placeholder="Enter your password"
              value={formData.password}
              onChange={(e) => setFormData({ ...formData, password: e.target.value })}
              required
              className="bg-white/5 border-white/10 text-white placeholder:text-gray-500 focus:border-[#6366f1] focus:ring-[#6366f1]/20 h-12 pr-12"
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

        <Button
          type="submit"
          disabled={loading}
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
        <p className="text-gray-400">
          Don't have an account?{" "}
          <Link href="/member/signup" className="text-[#6366f1] hover:text-[#818cf8] font-medium">
            Register here
          </Link>
        </p>
      </div>

      <div className="mt-4 text-center">
        <Link href="/auth/login" className="text-sm text-gray-500 hover:text-gray-400">
          Looking for cooperative admin login?
        </Link>
      </div>
    </AuthLayout>
  )
}
