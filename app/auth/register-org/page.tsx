"use client"

import type React from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Alert, AlertDescription } from "@/components/ui/alert"
import Link from "next/link"
import Image from "next/image"
import { useState } from "react"
import { AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, Loader2 } from "lucide-react"

import { SUBSCRIPTION_PLANS } from "@/lib/utils/subscription"

export default function RegisterOrgPage() {
  const [currentStep, setCurrentStep] = useState(1)
  const [formData, setFormData] = useState({
    // Step 1: Basic Organization Information
    orgName: "",
    orgType: "",
    yearEstablished: "",
    primarySector: "",

    // Step 2: Legal & Contact Information
    registrationType: "",
    registrationNumber: "",
    issuingAuthority: "",
    dateOfRegistration: "",
    officialEmail: "",
    officialPhone: "",
    street: "",
    city: "",
    lga: "",
    state: "",
    country: "Nigeria",

    // Step 3: Primary Admin Details
    adminName: "",
    adminRole: "",
    adminEmail: "",
    adminPhone: "",
    password: "",
    confirmPassword: "",

    // Step 4: Subscription Plan Selection
    selectedPlan: "standard_annual" as const, // Default to most popular
    billingCycle: "annual" as const,
  })

  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [registrationData, setRegistrationData] = useState<{
    cooperativeId: string
    email: string
  } | null>(null)

  const handleChange = (field: string, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }))
  }

  const validateStep = (step: number): boolean => {
    setError(null)

    if (step === 1) {
      if (!formData.orgName || !formData.orgType) {
        setError("Please fill in all required fields")
        return false
      }
    } else if (step === 2) {
      if (!formData.registrationType || !formData.officialEmail || !formData.officialPhone) {
        setError("Please fill in all required fields")
        return false
      }
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
      if (!emailRegex.test(formData.officialEmail)) {
        setError("Please enter a valid email address")
        return false
      }
    } else if (step === 3) {
      if (!formData.adminName || !formData.adminEmail || !formData.password || !formData.confirmPassword) {
        setError("Please fill in all required fields")
        return false
      }
      if (formData.password !== formData.confirmPassword) {
        setError("Passwords do not match")
        return false
      }
      // Enhanced password validation
      if (formData.password.length < 8) {
        setError("Password must be at least 8 characters")
        return false
      }
      if (!/[A-Z]/.test(formData.password)) {
        setError("Password must contain at least 1 uppercase letter")
        return false
      }
      if (!/[0-9]/.test(formData.password)) {
        setError("Password must contain at least 1 number")
        return false
      }
    } else if (step === 4) {
      if (!formData.selectedPlan) {
        setError("Please select a subscription plan")
        return false
      }
    }

    return true
  }

  const handleNext = () => {
    if (validateStep(currentStep)) {
      setCurrentStep((prev) => Math.min(prev + 1, 4))
    }
  }

  const handlePrevious = () => {
    setError(null)
    setCurrentStep((prev) => Math.max(prev - 1, 1))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!validateStep(4)) return

    setIsLoading(true)
    setError(null)

    try {
      // Build full address
      const fullAddress = [formData.street, formData.city, formData.lga, formData.state, formData.country]
        .filter(Boolean)
        .join(", ")

      const response = await fetch("/api/cooperative/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgName: formData.orgName,
          officialEmail: formData.officialEmail,
          officialPhone: formData.officialPhone,
          registrationNumber: formData.registrationNumber,
          adminName: formData.adminName,
          adminEmail: formData.adminEmail,
          password: formData.password,
          subscriptionPlan: formData.selectedPlan,
          address: fullAddress,
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || "Registration failed")
      }

      // Show success with payment instructions
      setRegistrationData({
        cooperativeId: data.cooperativeId,
        email: data.email,
      })
      setSuccess(true)
    } catch (error: unknown) {
      console.error("Registration error:", error)
      setError(
        error instanceof Error ? error.message : "An error occurred during registration. Please contact support.",
      )
    } finally {
      setIsLoading(false)
    }
  }

  // Get selected plan details
  const selectedPlanDetails = SUBSCRIPTION_PLANS[formData.selectedPlan]

  if (success && registrationData) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-muted/50 p-6">
        <Card className="w-full max-w-lg">
          <CardHeader>
            <div className="flex justify-center mb-4">
              <CheckCircle2 className="h-16 w-16 text-green-600" />
            </div>
            <CardTitle className="text-center text-2xl">Registration Successful!</CardTitle>
            <CardDescription className="text-center">
              Your cooperative has been registered and is pending approval.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Registration Summary */}
            <div className="rounded-lg border bg-muted/50 p-4 space-y-3">
              <h4 className="font-semibold">Registration Details</h4>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Cooperative ID:</span>
                <span className="font-mono font-bold">{registrationData.cooperativeId}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Admin Email:</span>
                <span className="font-medium">{registrationData.email}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Subscription:</span>
                <span className="font-medium">{selectedPlanDetails.name}</span>
              </div>
              <div className="flex justify-between text-sm border-t pt-3">
                <span className="font-semibold">Amount to Pay:</span>
                <span className="font-bold text-lg text-primary">
                  ₦{selectedPlanDetails.priceNaira.toLocaleString()}
                </span>
              </div>
            </div>

            {/* Approval & Payment Instructions */}
            <Alert>
              <AlertCircle className="h-4 w-4" />
              <AlertDescription className="text-sm">
                <strong>What happens next:</strong>
                <ol className="list-decimal list-inside mt-2 space-y-1">
                  <li>TrustCoop admin will review and approve your registration</li>
                  <li>Once approved, you can login with your email and password</li>
                  <li>
                    Make payment of <strong>₦{selectedPlanDetails.priceNaira.toLocaleString()}</strong> to activate your account
                  </li>
                  <li>
                    Send proof of payment to <strong>support@trustcoopapp.com</strong>
                  </li>
                  <li>
                    Include your Cooperative ID: <strong>{registrationData.cooperativeId}</strong>
                  </li>
                </ol>
              </AlertDescription>
            </Alert>

            {/* Bank Details */}
            <div className="rounded-lg border bg-blue-50 p-4 space-y-2">
              <h4 className="font-semibold text-blue-800">Payment Account Details</h4>
              <div className="text-sm space-y-1">
                <p>
                  <span className="text-muted-foreground">Bank:</span> <strong>Access Bank</strong>
                </p>
                <p>
                  <span className="text-muted-foreground">Account Name:</span>{" "}
                  <strong>TrustCoop Technologies Ltd</strong>
                </p>
                <p>
                  <span className="text-muted-foreground">Account Number:</span>{" "}
                  <strong className="font-mono">1234567890</strong>
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <Button asChild className="w-full">
                <Link href="/auth/login">Go to Login</Link>
              </Button>
              <p className="text-center text-xs text-muted-foreground">
                You can login after your registration is approved by TrustCoop admin.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-muted/50 p-6 md:p-10">
      <div className="w-full max-w-3xl">
        <div className="mb-8 flex justify-center">
          <Image src="/trustcoop-logo.png" alt="TrustCoop Logo" width={150} height={40} />
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-2xl">Register Your Cooperative</CardTitle>
            <CardDescription>Complete the 4-step process to get started with TrustCoop</CardDescription>

            {/* Step Indicator - Now 4 steps */}
            <div className="mt-6 flex items-center justify-between">
              {[1, 2, 3, 4].map((step) => (
                <div key={step} className="flex flex-1 items-center">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-full font-semibold ${
                      currentStep === step
                        ? "bg-primary text-primary-foreground"
                        : currentStep > step
                          ? "bg-primary/20 text-primary"
                          : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {step}
                  </div>
                  {step < 4 && <div className={`h-1 flex-1 ${currentStep > step ? "bg-primary/20" : "bg-muted"}`} />}
                </div>
              ))}
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit}>
              {/* Step 1: Basic Organization Information */}
              {currentStep === 1 && (
                <div className="space-y-4">
                  <h3 className="font-semibold text-foreground">Step 1: Basic Organization Information</h3>
                  <div className="grid gap-4">
                    <div className="grid gap-2">
                      <Label htmlFor="orgName">
                        Cooperative/Organization Name <span className="text-destructive">*</span>
                      </Label>
                      <Input
                        id="orgName"
                        placeholder="e.g., Staff Marketplace Cooperative Society"
                        required
                        value={formData.orgName}
                        onChange={(e) => handleChange("orgName", e.target.value)}
                      />
                    </div>

                    <div className="grid gap-2">
                      <Label htmlFor="orgType">
                        Organization Type <span className="text-destructive">*</span>
                      </Label>
                      <Select value={formData.orgType} onValueChange={(value) => handleChange("orgType", value)}>
                        <SelectTrigger id="orgType">
                          <SelectValue placeholder="Select organization type" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="staff">Staff Cooperative</SelectItem>
                          <SelectItem value="market">Market Cooperative</SelectItem>
                          <SelectItem value="trade">Trade/Artisan Cooperative</SelectItem>
                          <SelectItem value="others">Others</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="grid gap-2">
                        <Label htmlFor="yearEstablished">Year of Establishment</Label>
                        <Input
                          id="yearEstablished"
                          type="number"
                          placeholder="e.g., 2015"
                          min="1900"
                          max={new Date().getFullYear()}
                          value={formData.yearEstablished}
                          onChange={(e) => handleChange("yearEstablished", e.target.value)}
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor="primarySector">Primary Sector</Label>
                        <Input
                          id="primarySector"
                          placeholder="e.g., Agriculture, Finance"
                          value={formData.primarySector}
                          onChange={(e) => handleChange("primarySector", e.target.value)}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Step 2: Legal & Contact Information */}
              {currentStep === 2 && (
                <div className="space-y-4">
                  <h3 className="font-semibold text-foreground">Step 2: Legal & Contact Information</h3>
                  <div className="grid gap-4">
                    <div className="grid gap-2">
                      <Label htmlFor="registrationType">
                        Registration Type <span className="text-destructive">*</span>
                      </Label>
                      <Select
                        value={formData.registrationType}
                        onValueChange={(value) => handleChange("registrationType", value)}
                      >
                        <SelectTrigger id="registrationType">
                          <SelectValue placeholder="Select registration type" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="cac">CAC (Corporate Affairs Commission)</SelectItem>
                          <SelectItem value="state">State Cooperative Ministry</SelectItem>
                          <SelectItem value="union">Union/Association</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="grid gap-2">
                        <Label htmlFor="registrationNumber">Registration Number</Label>
                        <Input
                          id="registrationNumber"
                          placeholder="e.g., RC123456"
                          value={formData.registrationNumber}
                          onChange={(e) => handleChange("registrationNumber", e.target.value)}
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor="issuingAuthority">Issuing Authority</Label>
                        <Input
                          id="issuingAuthority"
                          placeholder="e.g., CAC, Ministry of Commerce"
                          value={formData.issuingAuthority}
                          onChange={(e) => handleChange("issuingAuthority", e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="grid gap-2">
                        <Label htmlFor="officialEmail">
                          Official Email <span className="text-destructive">*</span>
                        </Label>
                        <Input
                          id="officialEmail"
                          type="email"
                          placeholder="e.g., info@yourcooperative.com"
                          required
                          value={formData.officialEmail}
                          onChange={(e) => handleChange("officialEmail", e.target.value)}
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor="officialPhone">
                          Official Phone <span className="text-destructive">*</span>
                        </Label>
                        <Input
                          id="officialPhone"
                          type="tel"
                          placeholder="e.g., 08012345678"
                          required
                          value={formData.officialPhone}
                          onChange={(e) => handleChange("officialPhone", e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="grid gap-2">
                      <Label htmlFor="street">Street Address</Label>
                      <Input
                        id="street"
                        placeholder="e.g., 123 Main Street"
                        value={formData.street}
                        onChange={(e) => handleChange("street", e.target.value)}
                      />
                    </div>

                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="grid gap-2">
                        <Label htmlFor="city">City</Label>
                        <Input
                          id="city"
                          placeholder="e.g., Lagos"
                          value={formData.city}
                          onChange={(e) => handleChange("city", e.target.value)}
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor="lga">LGA</Label>
                        <Input
                          id="lga"
                          placeholder="e.g., Ikeja"
                          value={formData.lga}
                          onChange={(e) => handleChange("lga", e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="grid gap-2">
                      <Label htmlFor="state">State</Label>
                      <Input
                        id="state"
                        placeholder="e.g., Lagos State"
                        value={formData.state}
                        onChange={(e) => handleChange("state", e.target.value)}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Step 3: Primary Admin Details */}
              {currentStep === 3 && (
                <div className="space-y-4">
                  <h3 className="font-semibold text-foreground">Step 3: Primary Admin Details</h3>
                  <div className="grid gap-4">
                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="grid gap-2">
                        <Label htmlFor="adminName">
                          Full Name <span className="text-destructive">*</span>
                        </Label>
                        <Input
                          id="adminName"
                          placeholder="e.g., John Doe"
                          required
                          value={formData.adminName}
                          onChange={(e) => handleChange("adminName", e.target.value)}
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor="adminRole">Role/Position</Label>
                        <Input
                          id="adminRole"
                          placeholder="e.g., President, Secretary"
                          value={formData.adminRole}
                          onChange={(e) => handleChange("adminRole", e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="grid gap-2">
                        <Label htmlFor="adminEmail">
                          Email Address <span className="text-destructive">*</span>
                        </Label>
                        <Input
                          id="adminEmail"
                          type="email"
                          placeholder="e.g., john@example.com"
                          required
                          value={formData.adminEmail}
                          onChange={(e) => handleChange("adminEmail", e.target.value)}
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor="adminPhone">Phone Number</Label>
                        <Input
                          id="adminPhone"
                          type="tel"
                          placeholder="e.g., 08012345678"
                          value={formData.adminPhone}
                          onChange={(e) => handleChange("adminPhone", e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="grid gap-2">
                        <Label htmlFor="password">
                          Password <span className="text-destructive">*</span>
                        </Label>
                        <Input
                          id="password"
                          type="password"
                          placeholder="Min. 8 characters"
                          required
                          value={formData.password}
                          onChange={(e) => handleChange("password", e.target.value)}
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor="confirmPassword">
                          Confirm Password <span className="text-destructive">*</span>
                        </Label>
                        <Input
                          id="confirmPassword"
                          type="password"
                          placeholder="Re-enter password"
                          required
                          value={formData.confirmPassword}
                          onChange={(e) => handleChange("confirmPassword", e.target.value)}
                        />
                      </div>
                    </div>

                    {/* Password Requirements */}
                    <div className="rounded-lg border bg-muted/50 p-4">
                      <p className="text-sm font-medium text-foreground mb-2">Password Requirements:</p>
                      <ul className="space-y-1 text-sm text-muted-foreground">
                        <li className="flex items-center gap-2">
                          <CheckCircle2 className={`h-4 w-4 ${formData.password.length >= 8 ? 'text-green-600' : 'text-muted-foreground'}`} />
                          At least 8 characters
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckCircle2 className={`h-4 w-4 ${/[A-Z]/.test(formData.password) ? 'text-green-600' : 'text-muted-foreground'}`} />
                          At least 1 uppercase letter
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckCircle2 className={`h-4 w-4 ${/[0-9]/.test(formData.password) ? 'text-green-600' : 'text-muted-foreground'}`} />
                          At least 1 number
                        </li>
                      </ul>
                    </div>
                  </div>
                </div>
              )}

              {/* Step 4: Subscription Plan Selection */}
              {currentStep === 4 && (
                <div className="space-y-6">
                  <div>
                    <h3 className="font-semibold text-foreground text-lg">Step 4: Choose Your Subscription Plan</h3>
                    <p className="text-sm text-muted-foreground mt-1">
                      Select the plan that best fits your cooperative's needs. You can upgrade anytime.
                    </p>
                  </div>

                  {/* Billing Cycle Toggle */}
                  <div className="flex justify-center">
                    <div className="inline-flex rounded-lg border bg-muted p-1">
                      <button
                        type="button"
                        onClick={() => {
                          handleChange("billingCycle", "monthly")
                          // Update selected plan to monthly variant
                          if (formData.selectedPlan.includes("annual")) {
                            handleChange("selectedPlan", formData.selectedPlan.replace("annual", "monthly"))
                          }
                        }}
                        className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                          formData.billingCycle === "monthly"
                            ? "bg-background text-foreground shadow-sm"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Monthly
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          handleChange("billingCycle", "annual")
                          // Update selected plan to annual variant
                          if (formData.selectedPlan.includes("monthly")) {
                            handleChange("selectedPlan", formData.selectedPlan.replace("monthly", "annual"))
                          }
                        }}
                        className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                          formData.billingCycle === "annual"
                            ? "bg-background text-foreground shadow-sm"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Annual
                        <span className="ml-2 text-xs text-green-600 font-semibold">Save More</span>
                      </button>
                    </div>
                  </div>

                  {/* Plan Cards */}
                  <div className="grid gap-4 md:grid-cols-3">
                    {/* Basic Plan */}
                    <div
                      onClick={() =>
                        handleChange(
                          "selectedPlan",
                          formData.billingCycle === "monthly" ? "basic_monthly" : "basic_annual"
                        )
                      }
                      className={`cursor-pointer rounded-lg border-2 p-6 transition-all hover:shadow-md ${
                        formData.selectedPlan.startsWith("basic")
                          ? "border-primary bg-primary/5"
                          : "border-border hover:border-primary/50"
                      }`}
                    >
                      <div className="mb-4">
                        <h4 className="text-lg font-semibold text-foreground">Basic</h4>
                        <p className="text-sm text-muted-foreground">For small cooperatives</p>
                      </div>
                      <div className="mb-4">
                        <div className="text-3xl font-bold text-foreground">
                          ₦
                          {formData.billingCycle === "monthly"
                            ? SUBSCRIPTION_PLANS.basic_monthly.priceNaira.toLocaleString()
                            : SUBSCRIPTION_PLANS.basic_annual.priceNaira.toLocaleString()}
                        </div>
                        <div className="text-sm text-muted-foreground">
                          per {formData.billingCycle === "monthly" ? "month" : "year"}
                        </div>
                      </div>
                      <ul className="space-y-2 text-sm">
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className="h-4 w-4 text-green-600 mt-0.5 shrink-0" />
                          <span>Up to 100 members</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className="h-4 w-4 text-green-600 mt-0.5 shrink-0" />
                          <span>Basic savings & loans</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className="h-4 w-4 text-green-600 mt-0.5 shrink-0" />
                          <span>Email support</span>
                        </li>
                      </ul>
                    </div>

                    {/* Standard Plan */}
                    <div
                      onClick={() =>
                        handleChange(
                          "selectedPlan",
                          formData.billingCycle === "monthly" ? "standard_monthly" : "standard_annual"
                        )
                      }
                      className={`cursor-pointer rounded-lg border-2 p-6 transition-all hover:shadow-md relative ${
                        formData.selectedPlan.startsWith("standard")
                          ? "border-primary bg-primary/5"
                          : "border-border hover:border-primary/50"
                      }`}
                    >
                      <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                        <span className="bg-primary text-primary-foreground px-3 py-1 rounded-full text-xs font-semibold">
                          Most Popular
                        </span>
                      </div>
                      <div className="mb-4">
                        <h4 className="text-lg font-semibold text-foreground">Standard</h4>
                        <p className="text-sm text-muted-foreground">For growing cooperatives</p>
                      </div>
                      <div className="mb-4">
                        <div className="text-3xl font-bold text-foreground">
                          ₦
                          {formData.billingCycle === "monthly"
                            ? SUBSCRIPTION_PLANS.standard_monthly.priceNaira.toLocaleString()
                            : SUBSCRIPTION_PLANS.standard_annual.priceNaira.toLocaleString()}
                        </div>
                        <div className="text-sm text-muted-foreground">
                          per {formData.billingCycle === "monthly" ? "month" : "year"}
                        </div>
                        {formData.billingCycle === "annual" && (
                          <div className="text-xs text-green-600 font-medium mt-1">
                            Save ₦{SUBSCRIPTION_PLANS.standard_annual.savings?.toLocaleString()}!
                          </div>
                        )}
                      </div>
                      <ul className="space-y-2 text-sm">
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className="h-4 w-4 text-green-600 mt-0.5 shrink-0" />
                          <span>Up to 500 members</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className="h-4 w-4 text-green-600 mt-0.5 shrink-0" />
                          <span>SMS notifications</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className="h-4 w-4 text-green-600 mt-0.5 shrink-0" />
                          <span>Advanced reporting</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className="h-4 w-4 text-green-600 mt-0.5 shrink-0" />
                          <span>5 admin users</span>
                        </li>
                      </ul>
                    </div>

                    {/* Premium Plan */}
                    <div
                      onClick={() =>
                        handleChange(
                          "selectedPlan",
                          formData.billingCycle === "monthly" ? "premium_monthly" : "premium_annual"
                        )
                      }
                      className={`cursor-pointer rounded-lg border-2 p-6 transition-all hover:shadow-md ${
                        formData.selectedPlan.startsWith("premium")
                          ? "border-primary bg-primary/5"
                          : "border-border hover:border-primary/50"
                      }`}
                    >
                      <div className="mb-4">
                        <h4 className="text-lg font-semibold text-foreground">Premium</h4>
                        <p className="text-sm text-muted-foreground">For large cooperatives</p>
                      </div>
                      <div className="mb-4">
                        <div className="text-3xl font-bold text-foreground">
                          ₦
                          {formData.billingCycle === "monthly"
                            ? SUBSCRIPTION_PLANS.premium_monthly.priceNaira.toLocaleString()
                            : SUBSCRIPTION_PLANS.premium_annual.priceNaira.toLocaleString()}
                        </div>
                        <div className="text-sm text-muted-foreground">
                          per {formData.billingCycle === "monthly" ? "month" : "year"}
                        </div>
                        {formData.billingCycle === "annual" && (
                          <div className="text-xs text-green-600 font-medium mt-1">
                            Save ₦{SUBSCRIPTION_PLANS.premium_annual.savings?.toLocaleString()}!
                          </div>
                        )}
                      </div>
                      <ul className="space-y-2 text-sm">
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className="h-4 w-4 text-green-600 mt-0.5 shrink-0" />
                          <span>Unlimited members</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className="h-4 w-4 text-green-600 mt-0.5 shrink-0" />
                          <span>Unlimited SMS</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className="h-4 w-4 text-green-600 mt-0.5 shrink-0" />
                          <span>Custom reports</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <CheckCircle2 className="h-4 w-4 text-green-600 mt-0.5 shrink-0" />
                          <span>Dedicated support</span>
                        </li>
                      </ul>
                    </div>
                  </div>

                  {/* Selected Plan Summary */}
                  <div className="rounded-lg border bg-muted/50 p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-foreground">Selected Plan</p>
                        <p className="text-lg font-bold text-primary">{selectedPlanDetails.name}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm text-muted-foreground">Total Amount</p>
                        <p className="text-2xl font-bold text-foreground">
                          ₦{selectedPlanDetails.priceNaira.toLocaleString()}
                        </p>
                      </div>
                    </div>
                  </div>

                  <Alert className="border-blue-200 bg-blue-50">
                    <AlertCircle className="h-4 w-4 text-blue-600" />
                    <AlertDescription className="text-sm text-blue-800">
                      After registration approval, you'll receive payment instructions to activate your subscription.
                      You'll have access to a 7-day trial period while payment is being processed.
                    </AlertDescription>
                  </Alert>
                </div>
              )}

              {error && (
                <Alert variant="destructive" className="mt-4">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              {/* Navigation Buttons */}
              <div className="mt-6 flex justify-between">
                {currentStep > 1 ? (
                  <Button type="button" variant="outline" onClick={handlePrevious}>
                    <ChevronLeft className="mr-2 h-4 w-4" />
                    Previous
                  </Button>
                ) : (
                  <div />
                )}

                {currentStep < 4 ? (
                  <Button type="button" onClick={handleNext}>
                    Next
                    <ChevronRight className="ml-2 h-4 w-4" />
                  </Button>
                ) : (
                  <Button type="submit" disabled={isLoading}>
                    {isLoading ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Registering...
                      </>
                    ) : (
                      "Complete Registration"
                    )}
                  </Button>
                )}
              </div>
            </form>

            <div className="mt-6 text-center text-sm">
              Already have an account?{" "}
              <Link href="/auth/login" className="text-primary underline-offset-4 hover:underline">
                Login here
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
