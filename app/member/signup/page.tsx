"use client"

import type React from "react"
import { useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription } from "@/components/ui/alert"
import {
  Loader2,
  Eye,
  EyeOff,
  Building2,
  Mail,
  Lock,
  Phone,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  AlertCircle,
  User,
} from "lucide-react"
import { AuthLayout } from "@/components/auth/auth-layout"
import { validatePassword } from "@/lib/utils/validation"
import { toast } from "sonner"

export default function MemberSignupPage() {
  const router = useRouter()
  const [step, setStep] = useState(1)
  const [loading, setLoading] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [cooperative, setCooperative] = useState<{ id: string; name: string; slug: string } | null>(null)
  const [formData, setFormData] = useState({
    cooperativeId: "",
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    password: "",
    confirmPassword: "",
  })

  const verifyCooperative = async () => {
    if (!formData.cooperativeId.trim()) {
      setError("Please enter a Cooperative ID")
      return
    }

    setVerifying(true)
    setError("")

    try {
      const res = await fetch(`/api/cooperative/verify?cooperativeId=${formData.cooperativeId.trim().toUpperCase()}`)
      const data = await res.json()

      if (!res.ok || !data.cooperative) {
        setError("Cooperative not found. Please check the ID and try again.")
        setVerifying(false)
        return
      }

      setCooperative(data.cooperative)
      setStep(2)
    } catch (err) {
      setError("Failed to verify cooperative. Please try again.")
    } finally {
      setVerifying(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")

    if (formData.password !== formData.confirmPassword) {
      setError("Passwords do not match")
      return
    }

    // Validate strong password
    const passwordValidation = validatePassword(formData.password)
    if (!passwordValidation.isValid) {
      setError(passwordValidation.error || "Invalid password")
      return
    }

    setLoading(true)

    try {
      const res = await fetch("/api/member/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cooperativeId: formData.cooperativeId.trim().toUpperCase(),
          organizationId: cooperative?.id,
          firstName: formData.firstName.trim(),
          lastName: formData.lastName.trim(),
          email: formData.email.trim().toLowerCase(),
          phone: formData.phone.trim(),
          password: formData.password,
        }),
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error || "Registration failed")
        setLoading(false)
        return
      }

      toast.success("Registration successful!", {
        description: "Your account has been created. Please check your email for next steps.",
        icon: <CheckCircle2 className="h-4 w-4 text-green-500" />,
      })
      
      setSuccess(true)
    } catch (err) {
      setError("An error occurred. Please try again.")
      setLoading(false)
    }
  }

  if (success) {
    return (
      <AuthLayout
        title="Registration Complete"
        subtitle="Your account has been created successfully"
        showFeatures={false}
      >
        <div className="text-center py-8">
          <div className="mx-auto w-20 h-20 bg-[#000080]/20 rounded-full flex items-center justify-center mb-6">
            <CheckCircle2 className="h-10 w-10 text-[#4169E1]" />
          </div>
          <h3 className="text-xl font-semibold text-white mb-3">Welcome to {cooperative?.name}!</h3>
          <p className="text-gray-400 mb-8">
            Your membership account has been created. You can now log in to access your member dashboard.
          </p>
          <Button asChild className="w-full h-12 bg-[#000080] hover:bg-[#000060] text-white font-semibold">
            <Link href="/member/login">
              Continue to Login
              <ArrowRight className="ml-2 h-5 w-5" />
            </Link>
          </Button>
        </div>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title={step === 1 ? "Join Your Cooperative" : "Create Your Account"}
      subtitle={step === 1 ? "Enter your cooperative's ID to get started" : `Registering with ${cooperative?.name}`}
    >
      {/* Progress indicator */}
      <div className="flex items-center gap-3 mb-8">
        <div
          className={`flex items-center justify-center w-10 h-10 rounded-full text-sm font-bold ${
            step >= 1 ? "bg-[#000080] text-white" : "bg-white/10 text-gray-400"
          }`}
        >
          1
        </div>
        <div className={`h-1 flex-1 rounded-full ${step >= 2 ? "bg-[#000080]" : "bg-white/10"}`} />
        <div
          className={`flex items-center justify-center w-10 h-10 rounded-full text-sm font-bold ${
            step >= 2 ? "bg-[#000080] text-white" : "bg-white/10 text-gray-400"
          }`}
        >
          2
        </div>
      </div>

      {step === 1 ? (
        <div className="space-y-5">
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
              className="bg-white/5 border-white/10 text-white placeholder:text-gray-500 focus:border-[#000080] focus:ring-[#000080]/20 h-12 uppercase"
            />
            <p className="text-xs text-gray-500">Get this ID from your cooperative administrator</p>
          </div>

          <Button
            onClick={verifyCooperative}
            disabled={verifying}
            className="w-full h-12 bg-[#000080] hover:bg-[#000060] text-white font-semibold"
          >
            {verifying ? (
              <>
                <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                Verifying...
              </>
            ) : (
              <>
                Continue
                <ArrowRight className="ml-2 h-5 w-5" />
              </>
            )}
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          {error && (
            <Alert className="bg-red-500/10 border-red-500/30 text-red-200">
              <AlertCircle className="h-4 w-4 text-red-400" />
              <AlertDescription className="ml-2">{error}</AlertDescription>
            </Alert>
          )}

          {cooperative && (
            <div className="p-4 bg-[#000080]/10 border border-[#000080]/30 rounded-xl mb-2">
              <p className="font-semibold text-[#4169E1]">{cooperative.name}</p>
              <p className="text-sm text-[#4169E1]/70">Cooperative ID: {formData.cooperativeId.toUpperCase()}</p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="firstName" className="text-gray-300 flex items-center gap-2">
                <User className="h-4 w-4 text-gray-500" />
                First Name
              </Label>
              <Input
                id="firstName"
                placeholder="John"
                value={formData.firstName}
                onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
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
                onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                required
                className="bg-white/5 border-white/10 text-white placeholder:text-gray-500 focus:border-[#000080] focus:ring-[#000080]/20 h-12"
              />
            </div>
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
              className="bg-white/5 border-white/10 text-white placeholder:text-gray-500 focus:border-[#000080] focus:ring-[#000080]/20 h-12"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="phone" className="text-gray-300 flex items-center gap-2">
              <Phone className="h-4 w-4 text-gray-500" />
              Phone Number
            </Label>
            <Input
              id="phone"
              type="tel"
              placeholder="08012345678"
              value={formData.phone}
              onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              required
              className="bg-white/5 border-white/10 text-white placeholder:text-gray-500 focus:border-[#000080] focus:ring-[#000080]/20 h-12"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="password" className="text-gray-300 flex items-center gap-2">
              <Lock className="h-4 w-4 text-gray-500" />
              Password
            </Label>
            <div className="relative">
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                placeholder="Min 6 characters"
                value={formData.password}
                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                required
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

          <div className="space-y-2">
            <Label htmlFor="confirmPassword" className="text-gray-300">
              Confirm Password
            </Label>
            <Input
              id="confirmPassword"
              type="password"
              placeholder="Re-enter password"
              value={formData.confirmPassword}
              onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
              required
              className="bg-white/5 border-white/10 text-white placeholder:text-gray-500 focus:border-[#000080] focus:ring-[#000080]/20 h-12"
            />
          </div>

          <div className="flex gap-3 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setStep(1)
                setCooperative(null)
              }}
              className="flex-1 h-12 bg-white/5 border-white/10 text-gray-300 hover:bg-white/10 hover:text-white"
            >
              <ArrowLeft className="mr-2 h-5 w-5" />
              Back
            </Button>
            <Button
              type="submit"
              disabled={loading}
              className="flex-1 h-12 bg-[#000080] hover:bg-[#000060] text-white font-semibold"
            >
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                  Creating...
                </>
              ) : (
                "Create Account"
              )}
            </Button>
          </div>
        </form>
      )}

      <div className="mt-8 text-center">
        <p className="text-gray-400">
          Already have an account?{" "}
          <Link href="/member/login" className="text-[#4169E1] hover:text-[#6495ED] font-medium">
            Sign in here
          </Link>
        </p>
      </div>
    </AuthLayout>
  )
}
