"use client"

import type React from "react"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react"
import { type SubscriptionPlan } from "@/lib/utils/subscription"
import { PlanSelector } from "@/components/subscription/plan-selector"

export function CreateCooperativeForm() {
  const router = useRouter()
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<{ cooperativeId: string; email: string } | null>(null)

  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
    address: "",
    adminName: "",
    password: "",
    subscriptionPlan: "standard_annual" as SubscriptionPlan,
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setError(null)
    setSuccess(null)

    // Validate required fields
    if (!formData.name || !formData.adminName || !formData.email || !formData.phone || !formData.password) {
      setError("All fields marked with * are required. Please fill in all required fields.")
      setIsLoading(false)
      return
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(formData.email)) {
      setError("Please enter a valid email address")
      setIsLoading(false)
      return
    }

    // Validate password length
    if (formData.password.length < 6) {
      setError("Password must be at least 6 characters long")
      setIsLoading(false)
      return
    }

    try {
      const response = await fetch("/api/admin/create-cooperative", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || "Failed to create cooperative")
      }

      setSuccess({
        cooperativeId: data.cooperativeId,
        email: formData.email,
      })

      // Reset form
      setFormData({
        name: "",
        email: "",
        phone: "",
        address: "",
        adminName: "",
        password: "",
        subscriptionPlan: "standard_annual" as SubscriptionPlan,
      })

      // Refresh the page after a delay
      setTimeout(() => {
        router.push("/auth/super_admin/organizations")
      }, 3000)
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred")
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {success && (
        <Alert className="border-green-200 bg-green-50">
          <CheckCircle2 className="h-4 w-4 text-green-600" />
          <AlertDescription className="text-green-900">
            <strong>Cooperative created successfully!</strong>
            <br />
            Cooperative ID: <strong className="font-mono">{success.cooperativeId}</strong>
            <br />
            Login credentials have been sent to <strong>{success.email}</strong>
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4">
        <div className="grid gap-2">
          <Label htmlFor="name">Cooperative Name *</Label>
          <Input
            id="name"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            placeholder="e.g., Staff Marketplace Cooperative Society"
            required
          />
        </div>

        <div className="grid gap-2">
          <Label htmlFor="adminName">Administrator Name *</Label>
          <Input
            id="adminName"
            value={formData.adminName}
            onChange={(e) => setFormData({ ...formData, adminName: e.target.value })}
            placeholder="Full name of the cooperative administrator"
            required
          />
        </div>

        <div className="grid gap-2">
          <Label htmlFor="email">Email Address *</Label>
          <Input
            id="email"
            type="email"
            value={formData.email}
            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
            placeholder="admin@cooperative.com"
            required
          />
          <p className="text-xs text-muted-foreground">Login credentials will be sent to this email</p>
        </div>

        <div className="grid gap-2">
          <Label htmlFor="phone">Phone Number *</Label>
          <Input
            id="phone"
            type="tel"
            value={formData.phone}
            onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
            placeholder="+234 XXX XXX XXXX"
            required
          />
        </div>

        <div className="grid gap-2">
          <Label htmlFor="address">Address</Label>
          <Textarea
            id="address"
            value={formData.address}
            onChange={(e) => setFormData({ ...formData, address: e.target.value })}
            placeholder="Physical address of the cooperative"
            rows={3}
          />
        </div>

        <div className="space-y-4">
          <Label className="text-base font-semibold">Subscription Plan *</Label>
          <PlanSelector
            selectedPlan={formData.subscriptionPlan}
            onPlanChange={(plan) => setFormData({ ...formData, subscriptionPlan: plan })}
            showTrial={true}
          />
        </div>

        <div className="grid gap-2">
          <Label htmlFor="password">Default Password *</Label>
          <Input
            id="password"
            type="password"
            value={formData.password}
            onChange={(e) => setFormData({ ...formData, password: e.target.value })}
            placeholder="Create a password for this cooperative"
            required
            minLength={6}
          />
          <p className="text-xs text-muted-foreground">This password will be sent to the cooperative admin</p>
        </div>
      </div>

      <div className="flex gap-3">
        <Button type="submit" disabled={isLoading} className="flex-1">
          {isLoading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Creating...
            </>
          ) : (
            "Create Cooperative"
          )}
        </Button>
        <Button type="button" variant="outline" onClick={() => router.back()} disabled={isLoading}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
