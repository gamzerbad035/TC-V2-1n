"use client"

import type React from "react"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react"
import { SUBSCRIPTION_PLANS, type SubscriptionPlan } from "@/lib/utils/subscription"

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
          <RadioGroup
            value={formData.subscriptionPlan}
            onValueChange={(value) =>
              setFormData({ ...formData, subscriptionPlan: value as SubscriptionPlan })
            }
            className="space-y-3"
          >
            {/* Trial Option */}
            <div className="flex items-start space-x-3 rounded-lg border p-4 hover:bg-muted/50 cursor-pointer">
              <RadioGroupItem value="trial" id="trial" />
              <div className="flex-1">
                <Label htmlFor="trial" className="cursor-pointer font-medium">
                  Trial (7 Days)
                </Label>
                <p className="text-sm text-muted-foreground">Free trial with basic features</p>
                <p className="text-lg font-bold text-foreground mt-1">Free</p>
              </div>
            </div>

            {/* Basic Monthly */}
            <div className="flex items-start space-x-3 rounded-lg border p-4 hover:bg-muted/50 cursor-pointer">
              <RadioGroupItem value="basic_monthly" id="basic_monthly" />
              <div className="flex-1">
                <Label htmlFor="basic_monthly" className="cursor-pointer font-medium">
                  Basic - Monthly
                </Label>
                <p className="text-sm text-muted-foreground">Up to 100 members, basic features</p>
                <p className="text-lg font-bold text-foreground mt-1">
                  ₦{SUBSCRIPTION_PLANS.basic_monthly.priceNaira.toLocaleString()}/month
                </p>
              </div>
            </div>

            {/* Basic Annual */}
            <div className="flex items-start space-x-3 rounded-lg border p-4 hover:bg-muted/50 cursor-pointer">
              <RadioGroupItem value="basic_annual" id="basic_annual" />
              <div className="flex-1">
                <Label htmlFor="basic_annual" className="cursor-pointer font-medium">
                  Basic - Annual
                </Label>
                <p className="text-sm text-muted-foreground">Up to 100 members, basic features</p>
                <p className="text-lg font-bold text-foreground mt-1">
                  ₦{SUBSCRIPTION_PLANS.basic_annual.priceNaira.toLocaleString()}/year
                </p>
              </div>
            </div>

            {/* Standard Monthly */}
            <div className="flex items-start space-x-3 rounded-lg border p-4 hover:bg-muted/50 cursor-pointer">
              <RadioGroupItem value="standard_monthly" id="standard_monthly" />
              <div className="flex-1">
                <Label htmlFor="standard_monthly" className="cursor-pointer font-medium">
                  Standard - Monthly
                </Label>
                <p className="text-sm text-muted-foreground">Up to 500 members, SMS, advanced features</p>
                <p className="text-lg font-bold text-foreground mt-1">
                  ₦{SUBSCRIPTION_PLANS.standard_monthly.priceNaira.toLocaleString()}/month
                </p>
              </div>
            </div>

            {/* Standard Annual - Most Popular */}
            <div className="flex items-start space-x-3 rounded-lg border-2 border-primary bg-primary/5 p-4 hover:bg-primary/10 cursor-pointer relative">
              <RadioGroupItem value="standard_annual" id="standard_annual" />
              <div className="flex-1">
                <Label htmlFor="standard_annual" className="cursor-pointer font-medium">
                  Standard - Annual
                  <span className="ml-2 text-xs bg-primary text-primary-foreground px-2 py-0.5 rounded-full">
                    Popular
                  </span>
                </Label>
                <p className="text-sm text-muted-foreground">Up to 500 members, SMS, advanced features</p>
                <p className="text-lg font-bold text-primary mt-1">
                  ₦{SUBSCRIPTION_PLANS.standard_annual.priceNaira.toLocaleString()}/year
                </p>
                <p className="text-xs text-green-600 font-medium">
                  Save ₦{SUBSCRIPTION_PLANS.standard_annual.savings?.toLocaleString()}!
                </p>
              </div>
            </div>

            {/* Premium Monthly */}
            <div className="flex items-start space-x-3 rounded-lg border p-4 hover:bg-muted/50 cursor-pointer">
              <RadioGroupItem value="premium_monthly" id="premium_monthly" />
              <div className="flex-1">
                <Label htmlFor="premium_monthly" className="cursor-pointer font-medium">
                  Premium - Monthly
                </Label>
                <p className="text-sm text-muted-foreground">Unlimited members, all features</p>
                <p className="text-lg font-bold text-foreground mt-1">
                  ₦{SUBSCRIPTION_PLANS.premium_monthly.priceNaira.toLocaleString()}/month
                </p>
              </div>
            </div>

            {/* Premium Annual */}
            <div className="flex items-start space-x-3 rounded-lg border p-4 hover:bg-muted/50 cursor-pointer">
              <RadioGroupItem value="premium_annual" id="premium_annual" />
              <div className="flex-1">
                <Label htmlFor="premium_annual" className="cursor-pointer font-medium">
                  Premium - Annual
                </Label>
                <p className="text-sm text-muted-foreground">Unlimited members, all features</p>
                <p className="text-lg font-bold text-foreground mt-1">
                  ₦{SUBSCRIPTION_PLANS.premium_annual.priceNaira.toLocaleString()}/year
                </p>
                <p className="text-xs text-green-600 font-medium">
                  Save ₦{SUBSCRIPTION_PLANS.premium_annual.savings?.toLocaleString()}!
                </p>
              </div>
            </div>
          </RadioGroup>

          {/* Selected Plan Summary */}
          <div className="rounded-lg border border-primary/20 bg-primary/5 p-4 mt-4">
            <div className="flex items-center justify-between">
              <div>
                <Label className="text-base font-semibold">Selected Plan</Label>
                <p className="text-sm text-muted-foreground">
                  {SUBSCRIPTION_PLANS[formData.subscriptionPlan].name}
                </p>
              </div>
              <div className="text-right">
                <p className="text-2xl font-bold text-primary">
                  ₦{SUBSCRIPTION_PLANS[formData.subscriptionPlan].priceNaira.toLocaleString()}
                </p>
                <p className="text-xs text-muted-foreground">
                  {formData.subscriptionPlan.includes("monthly") ? "per month" : 
                   formData.subscriptionPlan === "trial" ? "7 days free" : "per year"}
                </p>
              </div>
            </div>
          </div>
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
