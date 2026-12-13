"use client"

import type React from "react"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { AlertCircle, CheckCircle2, Loader2, Eye, EyeOff } from "lucide-react"
import { type SubscriptionPlan } from "@/lib/utils/subscription"
import { PlanSelector } from "@/components/subscription/plan-selector"
import { FormFieldWrapper } from "@/components/cooperative/form-field-wrapper"
import {
  validateCooperativeName,
  validateTextField,
  validateEmail,
  validatePhone,
  validatePassword,
  validateAddress,
  validateSelect,
  validateCooperativeForm,
} from "@/lib/validation/cooperative-form"

export function CreateCooperativeForm() {
  const router = useRouter()
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<{ cooperativeId: string; email: string; portalAddress: string; invitationEmailSent:boolean } | null>(null)
  const [showPassword, setShowPassword] = useState(false)
  const [touched, setTouched] = useState<Record<string, boolean>>({})
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
    address: "",
    adminName: "",
    password: "",
    subscriptionPlan: "standard_annual" as SubscriptionPlan,
  })

  // Validate individual field and update fieldErrors state
  const validateField = (fieldName: string, value: string) => {
    let validationResult: { isValid: boolean; error?: string } = { isValid: true }

    switch (fieldName) {
      case "name":
        validationResult = validateCooperativeName(value)
        break
      case "adminName":
        validationResult = validateTextField(value, "Administrator name", {
          minLength: 2,
          maxLength: 255,
        })
        break
      case "email":
        validationResult = validateEmail(value)
        break
      case "phone":
        validationResult = validatePhone(value)
        break
      case "address":
        validationResult = validateAddress(value)
        break
      case "password":
        validationResult = validatePassword(value)
        break
      case "subscriptionPlan":
        validationResult = validateSelect(value, "Subscription Plan")
        break
    }

    if (!validationResult.isValid) {
      setFieldErrors((prev) => ({
        ...prev,
        [fieldName]: validationResult.error || "Invalid field",
      }))
    } else {
      setFieldErrors((prev) => {
        const newErrors = { ...prev }
        delete newErrors[fieldName]
        return newErrors
      })
    }
  }

  // Handle field blur event for real-time validation
  const handleFieldBlur = (fieldName: string, value: string) => {
    setTouched((prev) => ({ ...prev, [fieldName]: true }))
    validateField(fieldName, value)
  }

  // Handle field change event
  const handleFieldChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>, fieldName: string) => {
    const value = e.target.value
    setFormData((prev) => ({ ...prev, [fieldName]: value }))

    // Validate as user types if field was touched
    if (touched[fieldName]) {
      validateField(fieldName, value)
    }
  }

  // Check if form is completely valid
  const isFormValid = (): boolean => {
    const requiredErrors = validateCooperativeForm({
      name: formData.name,
      adminName: formData.adminName,
      email: formData.email,
      phone: formData.phone,
      address: formData.address,
      password: formData.password,
      planType: formData.subscriptionPlan,
    })

    return requiredErrors.length === 0
  }

  // Check if all required fields are filled (for submit button)
  const isSubmitDisabled =
    !isFormValid() ||
    isLoading ||
    Object.keys(fieldErrors).length > 0 ||
    !formData.name ||
    !formData.adminName ||
    !formData.email ||
    !formData.phone ||
    !formData.address ||
    !formData.password ||
    !formData.subscriptionPlan

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    // Mark all fields as touched
    setTouched({
      name: true,
      adminName: true,
      email: true,
      phone: true,
      address: true,
      password: true,
      subscriptionPlan: true,
    })

    // Final validation of all fields
    const validationErrors = validateCooperativeForm({
      name: formData.name,
      adminName: formData.adminName,
      email: formData.email,
      phone: formData.phone,
      address: formData.address,
      password: formData.password,
      planType: formData.subscriptionPlan,
    })

    if (validationErrors.length > 0) {
      const errorMap: Record<string, string> = {}
      validationErrors.forEach((err) => {
        errorMap[err.field] = err.message
      })
      setFieldErrors(errorMap)
      setError("Please correct the highlighted errors before submitting.")
      return
    }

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
        email: data.email,
        portalAddress: data.portalAddress,
        invitationEmailSent: data.invitationEmailSent,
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
      setFieldErrors({})
      setTouched({})

    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred")
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Form Status Alerts */}
      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {success && (
        <Alert className="border-green-200 bg-green-50 dark:border-green-900 dark:bg-green-950/30">
          <CheckCircle2 className="h-4 w-4 text-green-600" />
          <AlertDescription className="text-green-900 dark:text-green-300">
            <strong>Cooperative created successfully!</strong>
            <br />
            Cooperative ID: <strong className="font-mono">{success.cooperativeId}</strong>
            <br />
            <a className="break-all underline" href={success.portalAddress} target="_blank" rel="noreferrer">{success.portalAddress}</a>
            <br />
            {success.invitationEmailSent
              ? <>A password setup link was sent to <strong>{success.email}</strong>.</>
              : <>The invitation could not be sent. Ask the owner to use Forgot password on the sign-in page. Do not create another account.</>}
            <Button type="button" variant="outline" className="mt-3 block" onClick={()=>router.push("/auth/super_admin/organizations")}>View cooperatives</Button>
          </AlertDescription>
        </Alert>
      )}

      {/* Form Fields Section */}
      <div className="space-y-5">
        {/* Cooperative Name */}
        <FormFieldWrapper
          label="Cooperative Name"
          required
          error={touched.name ? fieldErrors.name : undefined}
          isValid={touched.name && !fieldErrors.name && formData.name.length > 0}
          hint="Enter the official name of your cooperative organization"
        >
          <Input
            id="name"
            value={formData.name}
            onChange={(e) => handleFieldChange(e, "name")}
            onBlur={(e) => handleFieldBlur("name", e.target.value)}
            placeholder="e.g., Staff Marketplace Cooperative Society"
            required
            aria-required="true"
            aria-describedby={fieldErrors.name ? "name-error" : "name-hint"}
            className="border-0 focus-visible:ring-2"
          />
        </FormFieldWrapper>

        {/* Administrator Name */}
        <FormFieldWrapper
          label="Administrator Name"
          required
          error={touched.adminName ? fieldErrors.adminName : undefined}
          isValid={touched.adminName && !fieldErrors.adminName && formData.adminName.length > 0}
          hint="Full name of the person managing this cooperative account"
        >
          <Input
            id="adminName"
            value={formData.adminName}
            onChange={(e) => handleFieldChange(e, "adminName")}
            onBlur={(e) => handleFieldBlur("adminName", e.target.value)}
            placeholder="Full name of the cooperative administrator"
            required
            aria-required="true"
            aria-describedby={fieldErrors.adminName ? "adminName-error" : "adminName-hint"}
            className="border-0 focus-visible:ring-2"
          />
        </FormFieldWrapper>

        {/* Email Address */}
        <FormFieldWrapper
          label="Email Address"
          required
          error={touched.email ? fieldErrors.email : undefined}
          isValid={touched.email && !fieldErrors.email && formData.email.length > 0}
          hint="The owner will receive a password setup link at this address."
        >
          <Input
            id="email"
            type="email"
            value={formData.email}
            onChange={(e) => handleFieldChange(e, "email")}
            onBlur={(e) => handleFieldBlur("email", e.target.value)}
            placeholder="admin@cooperative.com"
            required
            aria-required="true"
            aria-describedby={fieldErrors.email ? "email-error" : "email-hint"}
            className="border-0 focus-visible:ring-2"
          />
        </FormFieldWrapper>

        {/* Phone Number */}
        <FormFieldWrapper
          label="Phone Number"
          required
          error={touched.phone ? fieldErrors.phone : undefined}
          isValid={touched.phone && !fieldErrors.phone && formData.phone.length > 0}
          hint="Include country code (e.g., +234) followed by the phone number"
        >
          <Input
            id="phone"
            type="tel"
            value={formData.phone}
            onChange={(e) => handleFieldChange(e, "phone")}
            onBlur={(e) => handleFieldBlur("phone", e.target.value)}
            placeholder="+234 XXX XXX XXXX"
            required
            aria-required="true"
            aria-describedby={fieldErrors.phone ? "phone-error" : "phone-hint"}
            className="border-0 focus-visible:ring-2"
          />
        </FormFieldWrapper>

        {/* Physical Address */}
        <FormFieldWrapper
          label="Physical Address"
          required
          error={touched.address ? fieldErrors.address : undefined}
          isValid={touched.address && !fieldErrors.address && formData.address.length > 0}
          hint="Complete physical address of the cooperative organization"
        >
          <Textarea
            id="address"
            value={formData.address}
            onChange={(e) => handleFieldChange(e, "address")}
            onBlur={(e) => handleFieldBlur("address", e.target.value)}
            placeholder="Street address, city, state/region, postal code, country"
            required
            aria-required="true"
            aria-describedby={fieldErrors.address ? "address-error" : "address-hint"}
            rows={3}
            className="border-0 focus-visible:ring-2"
          />
        </FormFieldWrapper>

        {/* Subscription Plan */}
        <div className="space-y-3">
          <div className="flex items-center">
            <Label className="text-base font-semibold">Subscription Plan</Label>
            <span className="ml-1 text-red-500 font-semibold" title="This field is required" aria-label="required">
              *
            </span>
          </div>
          <div className={`rounded-lg border transition-all duration-200 ${fieldErrors.subscriptionPlan ? "border-red-500 bg-red-50 dark:bg-red-950/20" : "border-input"}`}>
            <PlanSelector
              selectedPlan={formData.subscriptionPlan}
              onPlanChange={(plan) => {
                setFormData((prev) => ({ ...prev, subscriptionPlan: plan }))
                if (touched.subscriptionPlan) {
                  validateField("subscriptionPlan", plan)
                }
              }}
              showTrial={true}
            />
          </div>
          {fieldErrors.subscriptionPlan && (
            <div className="flex items-start gap-2" role="alert">
              <AlertCircle className="w-4 h-4 text-red-500 mt-0.5 flex-shrink-0" aria-hidden="true" />
              <p className="text-sm text-red-600 dark:text-red-400">{fieldErrors.subscriptionPlan}</p>
            </div>
          )}
        </div>

        {/* Password Field */}
        <FormFieldWrapper
          label="Initial Password"
          required
          error={touched.password ? fieldErrors.password : undefined}
          isValid={touched.password && !fieldErrors.password && formData.password.length > 0}
          hint="Password must be at least 8 characters with uppercase, lowercase, number, and special character"
        >
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              value={formData.password}
              onChange={(e) => handleFieldChange(e, "password")}
              onBlur={(e) => handleFieldBlur("password", e.target.value)}
              placeholder="Create a strong password"
              required
              aria-required="true"
              aria-describedby={fieldErrors.password ? "password-error" : "password-hint"}
              className="border-0 focus-visible:ring-2 pr-10"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <p className="text-xs text-muted-foreground mt-1">The password stays private. The owner will receive a link to choose their own password.</p>
        </FormFieldWrapper>
      </div>

      {/* Form Actions */}
      <div className="flex gap-3 pt-4">
        <Button
          type="submit"
          disabled={isSubmitDisabled}
          className="flex-1"
          aria-label={isSubmitDisabled ? "Please fill all required fields to submit" : "Create cooperative"}
        >
          {isLoading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Creating Cooperative...
            </>
          ) : (
            "Create Cooperative"
          )}
        </Button>
        <Button type="button" variant="outline" onClick={() => router.back()} disabled={isLoading}>
          Cancel
        </Button>
      </div>

      {/* Form Completion Status */}
      {!success && (
        <div className="text-xs text-muted-foreground pt-2">
          <p>
            Completed fields: {[formData.name, formData.adminName, formData.email, formData.phone, formData.address, formData.password, formData.subscriptionPlan].filter(Boolean).length} of 7 required
          </p>
        </div>
      )}
    </form>
  )
}
