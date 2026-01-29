"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import Image from "next/image"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Loader2, User, MapPin, Briefcase, Users, ArrowRight, ArrowLeft, CheckCircle2, X } from "lucide-react"
import { validateAge } from "@/lib/utils/validation"
import { toast } from "sonner"

const steps = [
  { id: 1, title: "Personal Info", icon: User },
  { id: 2, title: "Address", icon: MapPin },
  { id: 3, title: "Employment", icon: Briefcase },
  { id: 4, title: "Next of Kin", icon: Users },
]

export default function CompleteProfilePage() {
  const router = useRouter()
  const [currentStep, setCurrentStep] = useState(1)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [uploading, setUploading] = useState(false)
  const [profilePictureUrl, setProfilePictureUrl] = useState("")
  const [formData, setFormData] = useState({
    // Personal Info
    dateOfBirth: "",
    // Address
    address: "",
    // Employment
    occupation: "",
    employer: "",
    monthlyIncome: "",
    // Next of Kin
    nextOfKinName: "",
    nextOfKinPhone: "",
    nextOfKinRelationship: "",
  })

  const handleNext = () => {
    if (currentStep < 4) {
      setCurrentStep(currentStep + 1)
    }
  }

  const handleBack = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1)
    }
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (!file.type.startsWith("image/")) {
      setError("Please select an image file")
      return
    }

    if (file.size > 5 * 1024 * 1024) {
      setError("Image size must be less than 5MB")
      return
    }

    setUploading(true)
    setError("")

    try {
      const formData = new FormData()
      formData.append("file", file)

      const res = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error || "Failed to upload image")
        return
      }

      setProfilePictureUrl(data.url)
    } catch (err) {
      setError("Failed to upload image. Please try again.")
    } finally {
      setUploading(false)
    }
  }

  const handleSubmit = async () => {
    setError("")
    
    // Validate age requirement
    if (formData.dateOfBirth) {
      const ageValidation = validateAge(formData.dateOfBirth)
      if (!ageValidation.isValid) {
        setError(ageValidation.error || "You must be at least 18 years old")
        return
      }
    }
    
    setLoading(true)

    try {
      const payload = {
        ...formData,
        profilePictureUrl: profilePictureUrl || null,
      }

      const res = await fetch("/api/member/auth/complete-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error || "Failed to update profile")
        setLoading(false)
        return
      }

      toast.success("Profile completed!", {
        description: "Your profile has been successfully updated.",
        icon: <CheckCircle2 className="h-4 w-4 text-green-500" />,
      })

      setTimeout(() => {
        window.location.href = "/member/dashboard"
      }, 1000)
    } catch (err) {
      setError("An error occurred. Please try again.")
      setLoading(false)
    }
  }

  const renderStep = () => {
    switch (currentStep) {
      case 1:
        return (
          <div className="space-y-4">
            {/* Profile Picture Upload */}
            <div className="space-y-2">
              <Label htmlFor="profilePicture">Profile Picture</Label>
              <div className="flex flex-col items-center gap-3">
                {profilePictureUrl ? (
                  <div className="relative">
                    <img
                      src={profilePictureUrl}
                      alt="Profile"
                      className="h-32 w-32 rounded-full object-cover border-4 border-[#000080]"
                    />
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      className="absolute -top-2 -right-2 h-8 w-8 rounded-full p-0"
                      onClick={() => setProfilePictureUrl("")}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ) : (
                  <div className="flex h-32 w-32 items-center justify-center rounded-full border-2 border-dashed border-muted-foreground bg-muted">
                    <User className="h-12 w-12 text-muted-foreground" />
                  </div>
                )}
                <div className="w-full">
                  <Input
                    id="profilePicture"
                    type="file"
                    accept="image/*"
                    onChange={handleFileUpload}
                    disabled={uploading}
                    className="cursor-pointer"
                  />
                  <p className="text-xs text-muted-foreground mt-1">
                    {uploading ? "Uploading..." : "Max size: 5MB. Formats: JPG, PNG"}
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="dateOfBirth">Date of Birth *</Label>
              <Input
                id="dateOfBirth"
                type="date"
                max={new Date(new Date().setFullYear(new Date().getFullYear() - 18)).toISOString().split("T")[0]}
                value={formData.dateOfBirth}
                onChange={(e) => setFormData({ ...formData, dateOfBirth: e.target.value })}
                required
              />
              <p className="text-xs text-muted-foreground">You must be at least 18 years old</p>
            </div>
          </div>
        )
      case 2:
        return (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="address">Residential Address</Label>
              <Input
                id="address"
                placeholder="Enter your full address"
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                required
              />
            </div>
          </div>
        )
      case 3:
        return (
          <div className="space-y-4">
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
            <div className="space-y-2">
              <Label htmlFor="nextOfKinName">Full Name</Label>
              <Input
                id="nextOfKinName"
                placeholder="Enter next of kin's name"
                value={formData.nextOfKinName}
                onChange={(e) => setFormData({ ...formData, nextOfKinName: e.target.value })}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="nextOfKinPhone">Phone Number</Label>
              <Input
                id="nextOfKinPhone"
                type="tel"
                placeholder="08012345678"
                value={formData.nextOfKinPhone}
                onChange={(e) => setFormData({ ...formData, nextOfKinPhone: e.target.value })}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="nextOfKinRelationship">Relationship</Label>
              <Select
                value={formData.nextOfKinRelationship}
                onValueChange={(value) => setFormData({ ...formData, nextOfKinRelationship: value })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select relationship" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="spouse">Spouse</SelectItem>
                  <SelectItem value="parent">Parent</SelectItem>
                  <SelectItem value="sibling">Sibling</SelectItem>
                  <SelectItem value="child">Child</SelectItem>
                  <SelectItem value="friend">Friend</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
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
      <div className="w-full max-w-lg">
        <div className="text-center mb-8">
          <Image src="/trustcoop-logo.png" alt="TrustCoop" width={140} height={40} className="mx-auto" />
          <h1 className="mt-6 text-2xl font-bold text-foreground">Complete Your Profile</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Please provide additional information to complete your registration
          </p>
        </div>

        {/* Step Indicator */}
        <div className="flex items-center justify-between mb-8 px-4">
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
                    className={`text-xs mt-1 ${isActive || isCompleted ? "text-[#000080] font-medium" : "text-muted-foreground"}`}
                  >
                    {step.title}
                  </span>
                </div>
                {index < steps.length - 1 && (
                  <div className={`w-8 h-0.5 mx-2 ${currentStep > step.id ? "bg-[#000080]" : "bg-muted"}`} />
                )}
              </div>
            )
          })}
        </div>

        <Card className="shadow-lg border-0">
          <CardHeader className="pb-4">
            <CardTitle className="text-lg">{steps[currentStep - 1].title}</CardTitle>
            <CardDescription>
              Step {currentStep} of {steps.length}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {error && (
              <Alert variant="destructive" className="mb-4">
                <AlertDescription>{error}</AlertDescription>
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
              {currentStep < 4 ? (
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
                    "Complete Registration"
                  )}
                </Button>
              )}
            </div>

            <div className="mt-4 text-center">
              <Button
                variant="link"
                onClick={() => router.push("/member/dashboard")}
                className="text-muted-foreground text-sm"
              >
                Skip for now
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
