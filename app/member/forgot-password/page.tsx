"use client"

import type React from "react"
import { useState } from "react"
import Link from "next/link"
import { ArrowLeft, Building2, KeyRound, Loader2, Mail, MailCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { AuthShell } from "@/components/auth/auth-shell"

export default function MemberForgotPasswordPage() {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState(false)
  const [formData, setFormData] = useState({
    cooperativeId: "",
    email: "",
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    setLoading(true)

    try {
      const res = await fetch("/api/member/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cooperativeId: formData.cooperativeId.trim().toUpperCase(),
          email: formData.email.trim().toLowerCase(),
        }),
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error || "Failed to process request")
        setLoading(false)
        return
      }

      setSuccess(true)
    } catch {
      setError("An error occurred. Please try again.")
      setLoading(false)
    }
  }

  if (success) {
    return (
      <AuthShell
        title="Check your email"
        icon={<MailCheck className="size-7" aria-hidden="true" />}
        description="If an account exists with that email, we've sent password reset instructions."
      >
        <Button asChild className="w-full">
          <Link href="/member/login">
            <ArrowLeft className="mr-2 size-4" aria-hidden="true" />
            Back to login
          </Link>
        </Button>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      title="Forgot your password?"
      icon={<KeyRound className="size-7" aria-hidden="true" />}
      description="Enter your details and we'll email you a secure reset link."
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <div className="space-y-2">
          <Label htmlFor="cooperativeId" className="flex items-center gap-2">
            <Building2 className="size-4 text-muted-foreground" aria-hidden="true" />
            Cooperative ID
          </Label>
          <Input
            id="cooperativeId"
            placeholder="e.g., COOP001"
            value={formData.cooperativeId}
            onChange={(e) => setFormData({ ...formData, cooperativeId: e.target.value })}
            required
            className="h-11 font-mono uppercase"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="email" className="flex items-center gap-2">
            <Mail className="size-4 text-muted-foreground" aria-hidden="true" />
            Email address
          </Label>
          <Input
            id="email"
            type="email"
            placeholder="your@email.com"
            value={formData.email}
            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
            required
            className="h-11"
          />
        </div>

        <Button type="submit" size="lg" className="w-full" disabled={loading}>
          {loading ? (
            <>
              <Loader2 className="mr-2 size-4 animate-spin" />
              Sending...
            </>
          ) : (
            "Send reset link"
          )}
        </Button>

        <Button asChild variant="ghost" className="w-full">
          <Link href="/member/login">
            <ArrowLeft className="mr-2 size-4" aria-hidden="true" />
            Back to login
          </Link>
        </Button>
      </form>
    </AuthShell>
  )
}

