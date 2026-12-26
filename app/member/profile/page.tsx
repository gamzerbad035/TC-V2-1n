"use client"

import {PhoneCheck} from "@/components/member/phone-check"
import {Identity} from "@/components/loans/identity"
import {useActionPassword} from "@/components/member/use-action-password"
import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { MemberNav } from "@/components/member/member-nav"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { User, Briefcase, Users, Shield, Loader2, CheckCircle2, Building2, AlertTriangle } from "lucide-react"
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

export default function MemberProfilePage() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const {requestPassword,passwordDialog}=useActionPassword()
  const [saving, setSaving] = useState(false)
  const [member, setMember] = useState<any>(null)
  const [organization, setOrganization] = useState<any>(null)
  const [formData, setFormData] = useState<any>({})
  const [saved, setSaved] = useState(false)
  const [validationErrors, setValidationErrors] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetchProfile()
  }, [])

  const fetchProfile = async () => {
    setError(null)
    try {
      const res = await fetch("/api/member/profile", { credentials: "include" })
      if (res.status === 401) {
        router.push("/member/login")
        return
      }
      const data = await res.json()
      if (!res.ok || !data.member || !data.organization) throw Error("Profile unavailable")
      setMember(data.member)
      setOrganization(data.organization)
      setFormData(data.member)
    } catch (error) {
      setError("Your profile could not be loaded. Please retry.")
    } finally {
      setLoading(false)
    }
  }

  const validateForm = (): boolean => {
    const errors: string[] = []
    setValidationErrors([])
    setError(null)

    // Validate required name fields
    if (!formData.first_name?.trim() && !formData.last_name?.trim()) {
      errors.push("At least first name or last name is required")
    }

    // Validate phone format
    if (formData.phone && formData.phone.trim()) {
      const phoneRegex = /^[0-9+\-\s()]{10,15}$/
      if (!phoneRegex.test(formData.phone.trim())) {
        errors.push("Phone number must be 10-15 digits")
      }
    }

    // Validate date of birth
    if (formData.date_of_birth) {
      const dob = new Date(formData.date_of_birth)
      const today = new Date()
      const age = today.getFullYear() - dob.getFullYear()
      
      if (isNaN(dob.getTime())) {
        errors.push("Invalid date of birth")
      } else if (age < 18) {
        errors.push("You must be at least 18 years old")
      } else if (age > 120) {
        errors.push("Please enter a valid date of birth")
      }
    }

    // Validate bank account number
    if (formData.bank_account_number && formData.bank_account_number.trim()) {
      const accountNum = formData.bank_account_number.trim()
      if (!/^\d{10}$/.test(accountNum)) {
        errors.push("Bank account number must be exactly 10 digits")
      }
    }

    // Validate bank details completeness
    const hasBankNumber = formData.bank_account_number && formData.bank_account_number.trim()
    const hasBankName = formData.bank_account_name && formData.bank_account_name.trim()
    const hasBankCode = formData.bank_code && formData.bank_code.trim()

    if ((hasBankNumber || hasBankName || hasBankCode) && !(hasBankNumber && hasBankName && hasBankCode)) {
      errors.push("All bank details (account number, account name, and bank) must be provided together")
    }

    // Validate monthly income
    if (formData.monthly_income !== undefined && formData.monthly_income !== null && formData.monthly_income !== "") {
      const income = parseFloat(formData.monthly_income)
      if (isNaN(income) || income < 0) {
        errors.push("Monthly income must be a positive number")
      }
    }

    if (errors.length > 0) {
      setValidationErrors(errors)
      toast.error("Please fix the validation errors")
      return false
    }

    return true
  }

  const handleSave = async () => {
    // Validate before submitting
    if (!validateForm()) {
      return
    }

    const bankChanged=["bank_account_number","bank_account_name","bank_code","bank_name"].some(k=>String(formData[k]??"").trim()!==String(member[k]??""))
    const confirmPassword=bankChanged?await requestPassword("Change your bank details? Your identity will need to be confirmed again."):undefined
    if(bankChanged&&!confirmPassword)return
    setSaving(true)
    setError(null)
    setValidationErrors([])

    try {
      const res = await fetch("/api/member/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({...formData,confirmPassword}),
      })

      const data = await res.json()

      if (res.ok) {
        setSaved(true)
        toast.success("Profile updated successfully")
        setTimeout(() => setSaved(false), 3000)
        await fetchProfile()
      } else {
        // Handle validation errors from server
        if (data.validationErrors && Array.isArray(data.validationErrors)) {
          setValidationErrors(data.validationErrors)
        }

        // Set error message
        const errorMsg = data.details || data.error || "Failed to save profile"
        setError(errorMsg)
        toast.error(errorMsg)
      }
    } catch (error: any) {
      console.error("Error saving profile:", error)
      const errorMsg = error?.message || "Network error. Please check your connection and try again."
      setError(errorMsg)
      toast.error(errorMsg)
    } finally {
      setSaving(false)
    }
  }

  const hasBankDetails = formData.bank_account_number && formData.bank_account_name && formData.bank_code

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <div className="container mx-auto px-4 py-8">
          <Skeleton className="h-8 w-48 mb-8" />
          <Skeleton className="h-96" />
        </div>
      </div>
    )
  }

  if (!member) return <main role="alert" className="mx-auto max-w-md p-8"><h1 className="text-xl font-semibold">Profile could not be loaded</h1><p className="mt-3">{error}</p><Button className="mt-4" onClick={fetchProfile}>Try again</Button></main>

  return (
    <div className="min-h-screen bg-background">
      <MemberNav member={member} organization={organization} />

      <main className="container mx-auto px-4 py-6 md:py-8">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-foreground md:text-3xl">My Profile</h1>
          <p className="text-sm text-muted-foreground">View and update your personal information</p>
        </div>

        {validationErrors.length > 0 && (
          <Alert variant="destructive" className="mb-6">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Validation Errors</AlertTitle>
            <AlertDescription>
              <ul className="list-disc list-inside space-y-1">
                {validationErrors.map((err, idx) => (
                  <li key={idx}>{err}</li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        )}

        {error && !validationErrors.length && (
          <Alert variant="destructive" className="mb-6">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Update Failed</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {!hasBankDetails && (
          <Alert variant="destructive" className="mb-6">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Bank Details Required</AlertTitle>
            <AlertDescription>
              Please add your bank account details in the "Bank Account" tab to apply for loans or services.
            </AlertDescription>
          </Alert>
        )}

        {passwordDialog}
        <div className="mb-5"><Identity key={JSON.stringify([member.full_name,member.phone,member.date_of_birth,member.bank_code,member.bank_account_number])}/></div>
        {/* Profile Header */}
        <Card className="mb-6">
          <CardContent className="p-6">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 bg-[#0055E7] rounded-full flex items-center justify-center text-2xl font-bold text-white">
                {member.first_name?.charAt(0) || member.full_name?.charAt(0) || "M"}
              </div>
              <div>
                <h2 className="text-xl font-bold">{member.full_name || `${member.first_name} ${member.last_name}`}</h2>
                <p className="text-muted-foreground">{member.email}</p>
                <div className="flex items-center gap-2 mt-1">
                  <Badge variant="outline">{member.member_id}</Badge>
                  <Badge
                    className={
                      member.status === "active" ? "bg-green-100 text-green-700" : "bg-yellow-100 text-yellow-700"
                    }
                  >
                    {member.status}
                  </Badge>
                  {hasBankDetails ? (
                    <Badge className="bg-green-100 text-green-700">Bank Added</Badge>
                  ) : (
                    <Badge className="bg-red-100 text-red-700">No Bank</Badge>
                  )}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Tabs defaultValue="personal">
          <TabsList className="mb-4">
            <TabsTrigger value="personal">Personal Info</TabsTrigger>
            <TabsTrigger value="bank">Bank Account</TabsTrigger>
            <TabsTrigger value="employment">Employment</TabsTrigger>
            <TabsTrigger value="nextofkin">Next of Kin</TabsTrigger>
            <TabsTrigger value="security">Security</TabsTrigger>
          </TabsList>

          <TabsContent value="personal">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <User className="h-5 w-5" />
                  Personal Information
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label>First Name *</Label>
                    <Input
                      value={formData.first_name || ""}
                      onChange={(e) => {
                        setFormData({ ...formData, first_name: e.target.value })
                        setValidationErrors([])
                        setError(null)
                      }}
                      className={validationErrors.some(e => e.includes("name")) ? "border-red-500" : ""}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Last Name *</Label>
                    <Input
                      value={formData.last_name || ""}
                      onChange={(e) => {
                        setFormData({ ...formData, last_name: e.target.value })
                        setValidationErrors([])
                        setError(null)
                      }}
                      className={validationErrors.some(e => e.includes("name")) ? "border-red-500" : ""}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Email</Label>
                    <Input value={member.email} disabled />
                  </div>
                  <div className="space-y-2">
                    <Label>Phone</Label>
                    <Input
                      value={formData.phone || ""}
                      onChange={(e) => {
                        setFormData({ ...formData, phone: e.target.value })
                        setValidationErrors([])
                        setError(null)
                      }}
                      placeholder="e.g., +234 800 000 0000"
                      className={validationErrors.some(e => e.includes("Phone") || e.includes("phone")) ? "border-red-500" : ""}
                    />
                    {formData.phone && !/^[0-9+\-\s()]{10,15}$/.test(formData.phone) && (
                      <p className="text-xs text-red-500">Phone number should be 10-15 digits</p>
                    )}
                    {organization?.memberSms && member.phone && <PhoneCheck key={member.phone} changed={formData.phone!==member.phone} verified={member.phone_verified} onVerified={()=>setMember({...member,phone_verified:true})}/>}
                  </div>
                  <div className="space-y-2">
                    <Label>Date of Birth</Label>
                    <Input
                      type="date"
                      value={formData.date_of_birth || ""}
                      onChange={(e) => {
                        setFormData({ ...formData, date_of_birth: e.target.value })
                        setValidationErrors([])
                        setError(null)
                      }}
                      max={new Date(new Date().setFullYear(new Date().getFullYear() - 18)).toISOString().split('T')[0]}
                      className={validationErrors.some(e => e.includes("birth") || e.includes("age")) ? "border-red-500" : ""}
                    />
                    <p className="text-xs text-muted-foreground">Must be at least 18 years old</p>
                  </div>
                  <div className="space-y-2">
                    <Label>Address</Label>
                    <Input
                      value={formData.address || ""}
                      onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    />
                  </div>
                </div>
                <Button onClick={handleSave} disabled={saving}>
                  {saving ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Saving...
                    </>
                  ) : saved ? (
                    <>
                      <CheckCircle2 className="mr-2 h-4 w-4" />
                      Saved!
                    </>
                  ) : (
                    "Save Changes"
                  )}
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="bank">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Building2 className="h-5 w-5" />
                  Bank Account Details
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <Alert>
                  <AlertTriangle className="h-4 w-4" />
                  <AlertTitle>Important</AlertTitle>
                  <AlertDescription>
                    Bank account details are required for loan disbursements and withdrawals. Please ensure the account
                    name matches your registered name.
                  </AlertDescription>
                </Alert>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Bank Name *</Label>
                    <Select
                      value={formData.bank_code || ""}
                      onValueChange={(value) => {
                        const bank = NIGERIAN_BANKS.find((b) => b.code === value)
                        setFormData({
                          ...formData,
                          bank_code: value,
                          bank_name: bank?.name || "",
                        })
                      }}
                    >
                      <SelectTrigger>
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
                    <Label>Account Number *</Label>
                    <Input
                      placeholder="Enter 10-digit account number"
                      maxLength={10}
                      value={formData.bank_account_number || ""}
                      onChange={(e) => {
                        setFormData({ ...formData, bank_account_number: e.target.value.replace(/\D/g, "") })
                        setValidationErrors([])
                        setError(null)
                      }}
                      className={validationErrors.some(e => e.includes("account number")) ? "border-red-500" : ""}
                    />
                    {formData.bank_account_number && formData.bank_account_number.length !== 10 && (
                      <p className="text-xs text-red-500">Account number must be exactly 10 digits</p>
                    )}
                  </div>
                  <div className="space-y-2 md:col-span-2">
                    <Label>Account Name *</Label>
                    <Input
                      placeholder="Enter account holder name"
                      value={formData.bank_account_name || ""}
                      onChange={(e) => setFormData({ ...formData, bank_account_name: e.target.value.toUpperCase() })}
                    />
                    <p className="text-xs text-muted-foreground">
                      This should match the name on your bank account exactly
                    </p>
                  </div>
                </div>

                {hasBankDetails && (
                  <div className="p-4 bg-green-50 rounded-lg border border-green-200">
                    <p className="font-medium text-green-800 mb-2">Your Disbursement Account</p>
                    <p className="text-green-700">{formData.bank_account_name}</p>
                    <p className="text-green-700">
                      {formData.bank_account_number} -{" "}
                      {NIGERIAN_BANKS.find((b) => b.code === formData.bank_code)?.name || formData.bank_name}
                    </p>
                  </div>
                )}

                <Button onClick={handleSave} disabled={saving}>
                  {saving ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    "Save Bank Details"
                  )}
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="employment">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Briefcase className="h-5 w-5" />
                  Employment Details
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Occupation</Label>
                    <Input
                      value={formData.occupation || ""}
                      onChange={(e) => setFormData({ ...formData, occupation: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Employer</Label>
                    <Input
                      value={formData.employer || ""}
                      onChange={(e) => setFormData({ ...formData, employer: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Monthly Income (NGN)</Label>
                    <Input
                      type="number"
                      value={formData.monthly_income || ""}
                      onChange={(e) => setFormData({ ...formData, monthly_income: e.target.value })}
                    />
                  </div>
                </div>
                <Button onClick={handleSave} disabled={saving}>
                  {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  Save Changes
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="nextofkin">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Users className="h-5 w-5" />
                  Next of Kin
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Full Name</Label>
                    <Input
                      value={formData.next_of_kin_name || ""}
                      onChange={(e) => setFormData({ ...formData, next_of_kin_name: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Phone</Label>
                    <Input
                      value={formData.next_of_kin_phone || ""}
                      onChange={(e) => setFormData({ ...formData, next_of_kin_phone: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Relationship</Label>
                    <Input
                      value={formData.next_of_kin_relationship || ""}
                      onChange={(e) => setFormData({ ...formData, next_of_kin_relationship: e.target.value })}
                    />
                  </div>
                </div>
                <Button onClick={handleSave} disabled={saving}>
                  {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  Save Changes
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="security">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Shield className="h-5 w-5" />
                  Security Settings
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Button variant="outline" onClick={() => router.push("/member/change-password")}>
                  Change Password
                </Button>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  )
}
