"use client"

import type React from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Alert, AlertDescription } from "@/components/ui/alert"
import Link from "next/link"
import { useState } from "react"
import { SiteHeader } from "@/components/landing/site-header"
import { SiteFooter } from "@/components/landing/site-footer"
import { AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, Loader2 } from "lucide-react"

import { SUBSCRIPTION_PLANS, type SubscriptionPlan } from "@/lib/utils/subscription"
import { PlanSelector } from "@/components/subscription/plan-selector"
import { validatePassword, validateAge } from "@/lib/utils/validation"
import { toast } from "sonner"

export default function RegisterOrgPage() {
  const [currentStep, setCurrentStep] = useState(1)
  const [formData, setFormData] = useState({
    // Step 1: Subscription Plan Selection
    selectedPlan: "standard_annual" as SubscriptionPlan, // Default to most popular
    billingCycle: "annual" as const,

    // Step 2: Basic Organization Information
    orgName: "",
    orgType: "",
    yearEstablished: "",
    primarySector: "",

    // Step 3: Legal & Contact Information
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

    // Step 4: Primary Admin Details
    adminName: "",
    adminRole: "",
    adminEmail: "",
    adminPhone: "",
    adminDateOfBirth: "",
    password: "",
    confirmPassword: "",
  })

  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [registrationData, setRegistrationData] = useState<{
    cooperativeId: string
    email: string
    isTrial?: boolean
    status?: string
    trialEndDate?: string
  } | null>(null)

  const handleChange = (field: string, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }))
  }

  const validateStep = (step: number): boolean => {
    setError(null)

    if (step === 1) {
      if (!formData.selectedPlan) {
        setError("Please select a subscription plan")
        return false
      }
      // Validate that selected plan is a valid option
      const validPlans = [
        "trial",
        "basic_monthly",
        "basic_annual",
        "standard_monthly",
        "standard_annual",
        "premium_monthly",
        "premium_annual",
      ]
      if (!validPlans.includes(formData.selectedPlan)) {
        setError("The selected subscription plan is invalid. Please choose a valid plan.")
        return false
      }
    } else if (step === 2) {
      if (!formData.orgName || !formData.orgType) {
        setError("Please fill in all required fields")
        return false
      }
    } else if (step === 3) {
      if (!formData.registrationType || !formData.officialEmail || !formData.officialPhone) {
        setError("Please fill in all required fields")
        return false
      }
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
      if (!emailRegex.test(formData.officialEmail)) {
        setError("Please enter a valid email address")
        return false
      }
    } else if (step === 4) {
      if (!formData.adminName || !formData.adminEmail || !formData.adminDateOfBirth || !formData.password || !formData.confirmPassword) {
        setError("Please fill in all required fields")
        return false
      }
      
      // Validate age (must be 18+)
      const ageValidation = validateAge(formData.adminDateOfBirth)
      if (!ageValidation.isValid) {
        setError(ageValidation.error || "Invalid date of birth")
        return false
      }
      
      if (formData.password !== formData.confirmPassword) {
        setError("Passwords do not match")
        return false
      }
      
      // Validate strong password
      const passwordValidation = validatePassword(formData.password)
      if (!passwordValidation.isValid) {
        setError(passwordValidation.error || "Invalid password")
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
        // Handle specific error codes with user-friendly messages
        let errorMessage = data.error || "Registration failed"

        if (data.code === "INVALID_PLAN") {
          errorMessage = `Invalid subscription plan selected. ${data.suggestions ? data.suggestions.join(" ") : "Please select a valid plan."}`
        } else if (data.code === "VALIDATION_ERROR" && data.errors) {
          errorMessage = data.errors.map((e: { message: string }) => e.message).join(". ")
        }

        throw new Error(errorMessage)
      }

      toast.success("Registration successful!", {
        description: "Your cooperative has been registered. Please check your email for next steps.",
        icon: <CheckCircle2 className="h-4 w-4 text-green-500" />,
      })

      setRegistrationData({
        cooperativeId: data.cooperativeId,
        email: formData.adminEmail,
        isTrial: data.isTrial,
        status: data.status,
        trialEndDate: data.trialEndDate,
      })
      setSuccess(true)
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : "An error occurred during registration. Please contact support."

      setError(errorMessage)
      toast.error("Registration failed", {
        description: errorMessage.slice(0, 100) + (errorMessage.length > 100 ? "..." : ""),
      })
    } finally {
      setIsLoading(false)
    }
  }

  // Get selected plan details
  const selectedPlanDetails = SUBSCRIPTION_PLANS[formData.selectedPlan]

  if (success && registrationData) {
    const isTrial = registrationData.isTrial
    const trialEndFormatted = registrationData.trialEndDate
      ? new Date(registrationData.trialEndDate).toLocaleDateString("en-NG", {
          day: "numeric",
          month: "long",
          year: "numeric",
        })
      : null

    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-muted/50 p-6">
        <Card className="w-full max-w-lg">
          <CardHeader>
            <div className="flex justify-center mb-4">
              <CheckCircle2 className="h-16 w-16 text-green-600" />
            </div>
            <CardTitle className="text-center text-2xl">Registration Successful!</CardTitle>
            <CardDescription className="text-center">
              {isTrial
                ? "Your cooperative is active. You can log in immediately."
                : "Your registration is pending admin approval."}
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
                <span className="text-muted-foreground">Plan:</span>
                <span className="font-medium">{selectedPlanDetails.name}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Status:</span>
                <span className={`font-semibold ${isTrial ? "text-green-600" : "text-amber-600"}`}>
                  {isTrial ? "Active (Trial)" : "Pending Approval"}
                </span>
              </div>
              {isTrial && trialEndFormatted && (
                <div className="flex justify-between text-sm border-t pt-3">
                  <span className="text-muted-foreground">Trial Expires:</span>
                  <span className="font-semibold">{trialEndFormatted}</span>
                </div>
              )}
              {!isTrial && (
                <div className="flex justify-between text-sm border-t pt-3">
                  <span className="font-semibold">Amount to Pay:</span>
                  <span className="font-bold text-lg text-primary">
                    ₦{selectedPlanDetails.priceNaira.toLocaleString()}
                  </span>
                </div>
              )}
            </div>

            {/* Trial: immediate access notice */}
            {isTrial && (
              <Alert className="border-green-200 bg-green-50">
                <CheckCircle2 className="h-4 w-4 text-green-600" />
                <AlertDescription className="text-sm text-green-800">
                  <strong>You&apos;re all set!</strong>
                  <ol className="list-decimal list-inside mt-2 space-y-1">
                    <li>Your 7-day free trial is now active — no payment required</li>
                    <li>Verify your email, then log in using your registered email and password</li>
                    <li>Your email verification link will be sent to <strong>{registrationData.email}</strong></li>
                    <li>Upgrade to a paid plan before the trial ends to keep your account active</li>
                  </ol>
                </AlertDescription>
              </Alert>
            )}

            {/* Paid plan: approval + payment instructions */}
            {!isTrial && (
              <>
                <Alert>
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription className="text-sm">
                    <strong>What happens next:</strong>
                    <ol className="list-decimal list-inside mt-2 space-y-1">
                      <li>TrustCoop admin will review and approve your registration</li>
                      <li>Once approved, you can log in with your email and password</li>
                      <li>
                        Make payment of <strong>₦{selectedPlanDetails.priceNaira.toLocaleString()}</strong> to activate your subscription
                      </li>
                      <li>
                        Send proof of payment to <strong>support@trustcoopapp.com</strong> with your Cooperative ID:{" "}
                        <strong>{registrationData.cooperativeId}</strong>
                      </li>
                    </ol>
                  </AlertDescription>
                </Alert>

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
              </>
            )}

            <div className="flex flex-col gap-3">
              <Button asChild className="w-full">
                <Link href="/auth/login">
                  {isTrial ? "Log In Now" : "Go to Login"}
                </Link>
              </Button>
              {!isTrial && (
                <p className="text-center text-xs text-muted-foreground">
                  You can log in after your registration is approved by TrustCoop admin.
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="min-h-screen w-full bg-muted/40">
      <SiteHeader />
      <div className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6 md:py-16">
        <div className="mb-8 text-center">
          <p className="text-sm font-medium uppercase tracking-wider text-primary">Get started</p>
          <h1 className="mt-2 text-balance text-3xl font-semibold tracking-tight text-foreground">
            Set up your cooperative on TrustCoop
          </h1>
        </div>

        <Card className="shadow-sm">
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
              {/* Step 1: Subscription Plan Selection */}
              {currentStep === 1 && (
                <div className="space-y-6">
                  <div>
                    <h3 className="font-semibold text-foreground text-lg">Step 1: Choose Your Subscription Plan</h3>
                    <p className="text-sm text-muted-foreground mt-1">
                      Start by selecting the plan that best fits your cooperative's needs. You can upgrade anytime.
                    </p>
                  </div>

                  <PlanSelector
                    selectedPlan={formData.selectedPlan}
                    onPlanChange={(plan) => handleChange("selectedPlan", plan)}
                    showTrial={true}
                  />

                  <Alert className="border-blue-200 bg-blue-50">
                    <AlertCircle className="h-4 w-4 text-blue-600" />
                    <AlertDescription className="text-sm text-blue-800">
                      {formData.selectedPlan === "trial"
                        ? "The 7-day free trial is activated immediately after registration — no payment or admin approval required. Verify your email before your first login."
                        : "After completing registration, TrustCoop admin will review and approve your account. Payment instructions will be provided to activate your subscription."}
                    </AlertDescription>
                  </Alert>
                </div>
              )}

              {/* Step 2: Basic Organization Information */}
              {currentStep === 2 && (
                <div className="space-y-4">
                  <h3 className="font-semibold text-foreground">Step 2: Basic Organization Information</h3>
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

              {/* Step 3: Legal & Contact Information */}
              {currentStep === 3 && (
                <div className="space-y-4">
                  <h3 className="font-semibold text-foreground">Step 3: Legal & Contact Information</h3>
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

              {/* Step 4: Primary Admin Details */}
              {currentStep === 4 && (
                <div className="space-y-4">
                  <h3 className="font-semibold text-foreground">Step 4: Primary Admin Details</h3>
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

                    <div className="grid gap-2">
                      <Label htmlFor="adminDateOfBirth">
                        Date of Birth <span className="text-destructive">*</span>
                      </Label>
                      <Input
                        id="adminDateOfBirth"
                        type="date"
                        required
                        max={new Date(new Date().setFullYear(new Date().getFullYear() - 18)).toISOString().split("T")[0]}
                        value={formData.adminDateOfBirth}
                        onChange={(e) => handleChange("adminDateOfBirth", e.target.value)}
                      />
                      <p className="text-xs text-muted-foreground">You must be at least 18 years old to register</p>
                    </div>

                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="grid gap-2">
                        <Label htmlFor="password">
                          Password <span className="text-destructive">*</span>
                        </Label>
                        <Input
                          id="password"
                          type="password"
                          placeholder="Min. 8 characters, include uppercase, number & symbol"
                          required
                          value={formData.password}
                          onChange={(e) => handleChange("password", e.target.value)}
                        />
                        <p className="text-xs text-muted-foreground">
                          Must include: uppercase, lowercase, number, and special character
                        </p>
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
      <SiteFooter />
    </div>
  )
}

