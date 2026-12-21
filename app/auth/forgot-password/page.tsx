"use client"

import type React from "react"
import { useState } from "react"
import Link from "@/components/shared/portal-link"
import { AlertCircle, ArrowLeft, CheckCircle2, KeyRound, Loader2, MailCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { AuthShell } from "@/components/auth/auth-shell"

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("")
  const [cooperativeId, setCooperativeId] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setError(null)
    setSuccess(false)

    try {
      const response = await fetch("/api/cooperative/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cooperativeId: cooperativeId.trim().toUpperCase(),
          email: email.trim().toLowerCase(),
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || "Failed to process request")
      }

      setSuccess(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred. Please try again.")
    } finally {
      setIsLoading(false)
    }
  }

  if (success) {
    return (
      <AuthShell
        title="Check your email"
        icon={<MailCheck className="size-7" aria-hidden="true" />}
        description={
          <>
            We&apos;ve sent a password reset link to <strong className="text-foreground">{email}</strong>. The link
            expires in 1 hour.
          </>
        }
      >
        <Button asChild variant="outline" className="w-full">
          <Link href="/auth/login">
            <ArrowLeft className="mr-2 size-4" aria-hidden="true" />
            Back to login
          </Link>
        </Button>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      title="Reset your password"
      icon={<KeyRound className="size-7" aria-hidden="true" />}
      description="Enter your email and Cooperative ID and we will send you a reset link."
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <Alert variant="destructive">
            <AlertCircle className="size-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <div className="space-y-2">
          <Label htmlFor="email">Email address</Label>
          <Input
            id="email"
            type="email"
            placeholder="admin@cooperative.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="h-11"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="cooperativeId">Cooperative ID</Label>
          <Input
            id="cooperativeId"
            placeholder="e.g., COOP12345678"
            value={cooperativeId}
            onChange={(e) => setCooperativeId(e.target.value.toUpperCase())}
            required
            className="h-11 font-mono"
          />
          <p className="text-xs text-muted-foreground">Your Cooperative ID was sent to your email during registration.</p>
        </div>

        <Button type="submit" size="lg" className="w-full" disabled={isLoading}>
          {isLoading ? (
            <>
              <Loader2 className="mr-2 size-4 animate-spin" />
              Sending reset link...
            </>
          ) : (
            "Send reset link"
          )}
        </Button>

        <Button asChild variant="ghost" className="w-full">
          <Link href="/auth/login">
            <ArrowLeft className="mr-2 size-4" aria-hidden="true" />
            Back to login
          </Link>
        </Button>
      </form>
    </AuthShell>
  )
}
