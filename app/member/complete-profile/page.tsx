"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import Image from "next/image"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Loader2, User, MapPin, Briefcase, Users, ArrowRight, ArrowLeft, CheckCircle2, X, Building2, AlertTriangle } from "lucide-react"
import { toast } from "sonner"

const NIGERIAN_BANKS = [
  { code: "044", name: "Access Bank" },
  { code: "023", name: "Citibank Nigeria" },
  { code: "063", name: "Diamond Bank" },
  { code: "050", name: "Ecobank Nigeria" },
  { code: "084", name: "Enterprise Bank" },
  { code: "070", name: "Fidelity Bank" },
  { code: "011", name: "First Bank of Nigeria" },
  { code: "214", name: "First City Monument Bank" },
  { code: "058", name: "Guaranty Trust Bank" },
  { code: "030", name: "Heritage Bank" },
  { code: "301", name: "Jaiz Bank" },
  { code: "082", name: "Keystone Bank" },
  { code: "014", name: "MainStreet Bank" },
  { code: "076", name: "Polaris Bank" },
  { code: "039", name: "Stanbic IBTC Bank" },
  { code: "232", name: "Sterling Bank" },
  { code: "032", name: "Union Bank of Nigeria" },
  { code: "033", name: "United Bank for Africa" },
  { code: "215", name: "Unity Bank" },
  { code: "035", name: "Wema Bank" },
  { code: "057", name: "Zenith Bank" },
  { code: "100", name: "Opay" },
  { code: "101", name: "PalmPay" },
  { code: "102", name: "Kuda Bank" },
  { code: "103", name: "Moniepoint" },
]

const steps = [
  { id: 1, title: "Personal Info", icon: User },
  { id: 2, title: "Address", icon: MapPin },
  { id: 3, title: "Employment", icon: Briefcase },
  { id: 4, title: "Bank Details", icon: Building2 },
  { id: 5, title: "Next of Kin", icon: Users },
]

export default function CompleteProfilePage() {
  const router = useRouter()
  const [currentStep, setCurrentStep] = useState(1)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [validationErrors, setValidationErrors] = useState<string[]>([])
  const [formData, setFormData] = useState({
    // Personal Info
    first_name: "",
    last_name: "",
    phone: "",
    dateOfBirth: "",
    // Address
    address: "",
    // Employment
    occupation: "",
    employer: "",
    monthlyIncome: "",
    // Bank Details
    bankCode: "",
    bankName: "",
    bankAccountNumber: "",
    bankAccountName: "",
    // Next of Kin
    nextOfKinName: "",
    nextOfKinPhone: "",
    nextOfKinRelationship: "",
  })

  useEffect(() => {
    // Fetch current member data to pre-fill form
    fetchMemberData()
  }, [])

  const fetchMemberData = async () => {
    try {
      const res = await fetch("/api/member/profile", { credentials: "include" })
      if (res.ok) {
        const data = await res.json()
        if (data.member) {
          setFormData({
            ...formData,
            first_name: data.member.first_name || "",
            last_name: data.member.last_name || "",
            phone: data.member.phone || "",
            dateOfBirth: data.member.date_of_birth || "",
            address: data.member.address || "",
            occupation: data.member.occupation || "",
            employer: data.member.employer || "",
            monthlyIncome: data.member.monthly_income || "",
            bankCode: data.member.bank_code || "",
            bankName: data.member.bank_name || "",
            bankAccountNumber: data.member.bank_account_number || "",
            bankAccountName: data.member.bank_account_name || "",
            nextOfKinName: data.member.next_of_kin_name || "",
            nextOfKinPhone: data.member.next_of_kin_phone || "",
            nextOfKinRelationship: data.member.next_of_kin_relationship || "",
          })
        }
      }
    } catch (err) {
      console.error("Error fetching member data:", err)
    }
  }

  const validateStep = (step: number): boolean => {
    const errors: string[] = []
    setValidationErrors([])
    setError("")

    switch (step) {
      case 1: // Personal Info
        if (!formData.first_name?.trim() || !formData.last_name?.trim()) {
          errors.push("First name and last name are required")
        }
        if (!formData.phone?.trim()) {
          errors.push("Phone number is required")
        } else if (!/^[0-9+\-\s()]{10,15}$/.test(formData.phone)) {
          errors.push("Phone number must be 10-15 digits")
        }
        if (!formData.dateOfBirth) {
          errors.push("Date of birth is required")
        } else {
          const dob = new Date(formData.dateOfBirth)
          const today = new Date()
          const age = today.getFullYear() - dob.getFullYear()
          if (age < 18) {
            errors.push("You must be at least 18 years old")
          } else if (age > 120) {
            errors.push("Please enter a valid date of birth")
          }
        }
        break

      case 2: // Address
        if (!formData.address?.trim()) {
          errors.push("Residential address is required")
        }
        break

      case 3: // Employment - Optional
        if (formData.monthlyIncome && formData.monthlyIncome.trim()) {
          const income = parseFloat(formData.monthlyIncome)
          if (isNaN(income) || income < 0) {
            errors.push("Monthly income must be a positive number")
          }
        }
        break

      case 4: // Bank Details
        if (!formData.bankCode) {
          errors.push("Bank name is required")
        }
        if (!formData.bankAccountNumber?.trim()) {
          errors.push("Bank account number is required")
        } else if (!/^\d{10}$/.test(formData.bankAccountNumber.trim())) {
          errors.push("Bank account number must be exactly 10 digits")
        }
        if (!formData.bankAccountName?.trim()) {
          errors.push("Bank account name is required")
        }
        break

      case 5: // Next of Kin
        if (!formData.nextOfKinName?.trim()) {
          errors.push("Next of kin name is required")
        }
        if (!formData.nextOfKinPhone?.trim()) {
          errors.push("Next of kin phone number is required")
        } else if (!/^[0-9+\-\s()]{10,15}$/.test(formData.nextOfKinPhone)) {
          errors.push("Next of kin phone number must be 10-15 digits")
        }
        if (!formData.nextOfKinRelationship) {
          errors.push("Relationship is required")
        }
        break
    }

    if (errors.length > 0) {
      setValidationErrors(errors)
      toast.error("Please complete all required fields")
      return false
    }

    return true
  }

  const handleNext = () => {
    if (validateStep(currentStep)) {
      if (currentStep < 5) {
        setCurrentStep(currentStep + 1)
        setValidationErrors([])
        setError("")
      }
    }
  }

  const handleBack = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1)
      setValidationErrors([])
      setError("")
    }
  }

  const handleSubmit = async () => {
    // Validate all steps
    for (let i = 1; i <= 5; i++) {
      if (!validateStep(i)) {
        setCurrentStep(i)
        return
      }
    }

    setError("")
    setLoading(true)

    try {
      const payload = {
        first_name: formData.first_name.trim(),
        last_name: formData.last_name.trim(),
        phone: formData.phone.trim(),
        date_of_birth: formData.dateOfBirth,
        address: formData.address.trim(),
        occupation: formData.occupation?.trim() || null,
        employer: formData.employer?.trim() || null,
        monthly_income: formData.monthlyIncome ? parseFloat(formData.monthlyIncome) : null,
        bank_code: formData.bankCode,
        bank_name: formData.bankName,
        bank_account_number: formData.bankAccountNumber.trim(),
        bank_account_name: formData.bankAccountName.trim().toUpperCase(),
        next_of_kin_name: formData.nextOfKinName.trim(),
        next_of_kin_phone: formData.nextOfKinPhone.trim(),
        next_of_kin_relationship: formData.nextOfKinRelationship,
      }

      const res = await fetch("/api/member/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      })

      const data = await res.json()

      if (!res.ok) {
        if (data.validationErrors && Array.isArray(data.validationErrors)) {
          setValidationErrors(data.validationErrors)
        }
        const errorMsg = data.details || data.error || "Failed to complete profile"
        setError(errorMsg)
        toast.error(errorMsg)
        setLoading(false)
        return
      }

      toast.success("Profile completed!", {
        description: "Your profile has been successfully updated. Redirecting to dashboard...",
        icon: <CheckCircle2 className="h-4 w-4 text-green-500" />,
      })

      setTimeout(() => {
        window.location.href = "/member/dashboard"
      }, 1500)
    } catch (err: any) {
      const errorMsg = err?.message || "An error occurred. Please try again."
      setError(errorMsg)
      toast.error(errorMsg)
      setLoading(false)
    }
  }

  const renderStep = () => {
    switch (currentStep) {
      case 1:
        return (
          <div className="space-y-4">
            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>Required Information</AlertTitle>
              <AlertDescription>All fields marked with * are required to continue</AlertDescription>
            </Alert>

            <div className="space-y-2">
              <Label htmlFor="first_name">First Name *</Label>
              <Input
                id="first_name"
                placeholder="Enter your first name"
                value={formData.first_name}
                onChange={(e) => setFormData({ ...formData, first_name: e.target.value })}
                className={validationErrors.some(e => e.includes("name")) ? "border-red-500" : ""}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="last_name">Last Name *</Label>
              <Input
                id="last_name"
                placeholder="Enter your last name"
                value={formData.last_name}
                onChange={(e) => setFormData({ ...formData, last_name: e.target.value })}
                className={validationErrors.some(e => e.includes("name")) ? "border-red-500" : ""}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="phone">Phone Number *</Label>
              <Input
                id="phone"
                type="tel"
                placeholder="e.g., +234 800 000 0000"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                className={validationErrors.some(e => e.includes("Phone") || e.includes("phone")) ? "border-red-500" : ""}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="dateOfBirth">Date of Birth *</Label>
              <Input
                id="dateOfBirth"
                type="date"
                max={new Date(new Date().setFullYear(new Date().getFullYear() - 18)).toISOString().split("T")[0]}
                value={formData.dateOfBirth}
                onChange={(e) => setFormData({ ...formData, dateOfBirth: e.target.value })}
                className={validationErrors.some(e => e.includes("birth") || e.includes("age")) ? "border-red-500" : ""}
              />
              <p className="text-xs text-muted-foreground">You must be at least 18 years old</p>
            </div>
          </div>
        )

      case 2:
        return (
          <div className="space-y-4">
            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>Residential Address</AlertTitle>
              <AlertDescription>Your full residential address is required</AlertDescription>
            </Alert>

            <div className="space-y-2">
              <Label htmlFor="address">Full Address *</Label>
              <Input
                id="address"
                placeholder="e.g., No 10 Main Street, Ikeja, Lagos"
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                className={validationErrors.some(e => e.includes("address")) ? "border-red-500" : ""}
              />
            </div>
          </div>
        )

      case 3:
        return (
          <div className="space-y-4">
            <Alert>
              <AlertDescription>Employment information helps us serve you better (optional)</AlertDescription>
            </Alert>

            <div className="space-y-2">
              <Label htmlFor="occupation">Occupation</Label>
              <Input
                id="occupation"
                placeholder="e.g., Software Developer"
                value={formData.occupation}
                onChange={(e) => setFormData({ ...formData, occupation: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="employer">Employer/Company</Label>
              <Input
                id="employer"
                placeholder="e.g., ABC Company Ltd"
                value={formData.employer}
                onChange={(e) => setFormData({ ...formData, employer: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="monthlyIncome">Monthly Income (NGN)</Label>
              <Input
                id="monthlyIncome"
                type="number"
                placeholder="e.g., 150000"
                value={formData.monthlyIncome}
                onChange={(e) => setFormData({ ...formData, monthlyIncome: e.target.value })}
              />
            </div>
          </div>
        )

      case 4:
        return (
          <div className="space-y-4">
            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>Bank Account Required</AlertTitle>
              <AlertDescription>
                Bank account details are required for loan disbursements and withdrawals. Ensure the account name matches your registered name.
              </AlertDescription>
            </Alert>

            <div className="space-y-2">
              <Label htmlFor="bankCode">Bank Name *</Label>
              <Select
                value={formData.bankCode}
                onValueChange={(value) => {
                  const bank = NIGERIAN_BANKS.find((b) => b.code === value)
                  setFormData({
                    ...formData,
                    bankCode: value,
                    bankName: bank?.name || "",
                  })
                }}
              >
                <SelectTrigger className={validationErrors.some(e => e.includes("Bank name")) ? "border-red-500" : ""}>
                  <SelectValue placeholder="Select your bank" />
                </SelectTrigger>
                <SelectContent>
                  {NIGERIAN_BANKS.map((bank) => (
                    <SelectItem key={bank.code} value={bank.code}>
                      {bank.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="bankAccountNumber">Account Number *</Label>
              <Input
                id="bankAccountNumber"
                placeholder="Enter 10-digit account number"
                maxLength={10}
                value={formData.bankAccountNumber}
                onChange={(e) => setFormData({ ...formData, bankAccountNumber: e.target.value.replace(/\D/g, "") })}
                className={validationErrors.some(e => e.includes("account number")) ? "border-red-500" : ""}
              />
              {formData.bankAccountNumber && formData.bankAccountNumber.length !== 10 && (
                <p className="text-xs text-red-500">Account number must be exactly 10 digits</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="bankAccountName">Account Name *</Label>
              <Input
                id="bankAccountName"
                placeholder="Enter account holder name"
                value={formData.bankAccountName}
                onChange={(e) => setFormData({ ...formData, bankAccountName: e.target.value.toUpperCase() })}
                className={validationErrors.some(e => e.includes("account name")) ? "border-red-500" : ""}
              />
              <p className="text-xs text-muted-foreground">
                This should match your registered name
              </p>
            </div>
          </div>
        )

      case 5:
        return (
          <div className="space-y-4">
            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>Next of Kin Information</AlertTitle>
              <AlertDescription>Required for emergencies and beneficiary purposes</AlertDescription>
            </Alert>

            <div className="space-y-2">
              <Label htmlFor="nextOfKinName">Full Name *</Label>
              <Input
                id="nextOfKinName"
                placeholder="Enter next of kin's full name"
                value={formData.nextOfKinName}
                onChange={(e) => setFormData({ ...formData, nextOfKinName: e.target.value })}
                className={validationErrors.some(e => e.includes("Next of kin name")) ? "border-red-500" : ""}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="nextOfKinPhone">Phone Number *</Label>
              <Input
                id="nextOfKinPhone"
                type="tel"
                placeholder="e.g., 08012345678"
                value={formData.nextOfKinPhone}
                onChange={(e) => setFormData({ ...formData, nextOfKinPhone: e.target.value })}
                className={validationErrors.some(e => e.includes("Next of kin phone")) ? "border-red-500" : ""}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="bankCode">Select Bank *</Label>
              <Select
                value={formData.bankCode}
                onValueChange={(value) => {
                  const selectedBank = NIGERIAN_BANKS.find(b => b.code === value)
                  setFormData({ 
                    ...formData, 
                    bankCode: value,
                    bankName: selectedBank?.name || ""
                  })
                }}
              >
                <SelectTrigger className={validationErrors.some(e => e.includes("Bank name")) ? "border-red-500" : ""}>
                  <SelectValue placeholder="Select your bank" />
                </SelectTrigger>
                <SelectContent>
                  {NIGERIAN_BANKS.map((bank) => (
                    <SelectItem key={bank.code} value={bank.code}>
                      {bank.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        )

      default:
        return null
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#000080]/10 via-white to-blue-50 flex items-center justify-center p-4">
      <div className="w-full max-w-2xl">
        <div className="text-center mb-8">
          <Image src="/trustcoop-logo.png" alt="TrustCoop" width={140} height={40} className="mx-auto" />
          <h1 className="mt-6 text-2xl font-bold text-foreground">Complete Your Profile</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Complete all required fields to access your dashboard
          </p>
        </div>

        {/* Step Indicator */}
        <div className="flex items-center justify-between mb-8 px-2 overflow-x-auto">
          {steps.map((step, index) => {
            const StepIcon = step.icon
            const isActive = currentStep === step.id
            const isCompleted = currentStep > step.id
            return (
              <div key={step.id} className="flex items-center">
                <div className="flex flex-col items-center">
                  <div
                    className={`flex items-center justify-center w-10 h-10 rounded-full border-2 transition-colors ${
                      isActive
                        ? "border-[#000080] bg-[#000080] text-white"
                        : isCompleted
                          ? "border-[#000080] bg-[#000080] text-white"
                          : "border-muted bg-background text-muted-foreground"
                    }`}
                  >
                    {isCompleted ? <CheckCircle2 className="h-5 w-5" /> : <StepIcon className="h-5 w-5" />}
                  </div>
                  <span
                    className={`text-xs mt-1 text-center ${isActive || isCompleted ? "text-[#000080] font-medium" : "text-muted-foreground"}`}
                  >
                    {step.title}
                  </span>
                </div>
                {index < steps.length - 1 && (
                  <div className={`w-8 h-0.5 mx-1 ${currentStep > step.id ? "bg-[#000080]" : "bg-muted"}`} />
                )}
              </div>
            )
          })}
        </div>

        <Card className="shadow-lg border-0">
          <CardHeader className="pb-4">
            <CardTitle className="text-lg">{steps[currentStep - 1].title}</CardTitle>
            <CardDescription>
              Step {currentStep} of {steps.length} - All fields marked with * are required
            </CardDescription>
          </CardHeader>
          <CardContent>
            {error && (
              <Alert variant="destructive" className="mb-4">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Error</AlertTitle>
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            {validationErrors.length > 0 && (
              <Alert variant="destructive" className="mb-4">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Please fix the following errors:</AlertTitle>
                <AlertDescription>
                  <ul className="list-disc list-inside space-y-1 mt-2">
                    {validationErrors.map((err, idx) => (
                      <li key={idx} className="text-sm">{err}</li>
                    ))}
                  </ul>
                </AlertDescription>
              </Alert>
            )}

            {renderStep()}

            <div className="flex gap-3 mt-6">
              {currentStep > 1 && (
                <Button variant="outline" onClick={handleBack} className="flex-1 bg-transparent">
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  Back
                </Button>
              )}
              {currentStep < 5 ? (
                <Button onClick={handleNext} className="flex-1 bg-[#000080] hover:bg-[#000060]">
                  Next
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              ) : (
                <Button onClick={handleSubmit} className="flex-1 bg-[#000080] hover:bg-[#000060]" disabled={loading}>
                  {loading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="mr-2 h-4 w-4" />
                      Complete Registration
                    </>
                  )}
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
