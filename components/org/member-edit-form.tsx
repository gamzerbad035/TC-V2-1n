"use client"

import type React from "react"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ArrowLeft, Loader2, Save } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"

interface Member {
  id: string
  email: string
  full_name?: string
  first_name?: string
  last_name?: string
  phone?: string
  address?: string
  occupation?: string
  employer?: string
  date_of_birth?: string
  member_id?: string
  status: string
  monthly_contribution_amount?: number
  monthly_income?: number
  next_of_kin_name?: string
  next_of_kin_phone?: string
  next_of_kin_relationship?: string
  bank_account_number?: string
  bank_account_name?: string
  bank_code?: string
  profile_picture_url?: string
  created_at?: string
  updated_at?: string
  approved_at?: string
  user_id?: string
}

interface MemberEditFormProps {
  member: Member
  organizationId: string
}

export function MemberEditForm({ member, organizationId }: MemberEditFormProps) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const [formData, setFormData] = useState({
    first_name: member.first_name || member.full_name?.split(" ")[0] || "",
    last_name: member.last_name || member.full_name?.split(" ").slice(1).join(" ") || "",
    email: member.email || "",
    phone: member.phone || "",
    address: member.address || "",
    occupation: member.occupation || "",
    employer: member.employer || "",
    monthly_income: member.monthly_income || 0,
    date_of_birth: member.date_of_birth || "",
    status: member.status || "pending",
    monthly_contribution_amount: member.monthly_contribution_amount || 0,
    next_of_kin_name: member.next_of_kin_name || "",
    next_of_kin_phone: member.next_of_kin_phone || "",
    next_of_kin_relationship: member.next_of_kin_relationship || "",
    bank_account_number: member.bank_account_number || "",
    bank_account_name: member.bank_account_name || "",
    bank_code: member.bank_code || "",
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setSuccess(null)

    try {
      const res = await fetch(`/api/cooperative/members/${member.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...formData,
          full_name: `${formData.first_name} ${formData.last_name}`.trim(),
          organizationId,
        }),
      })

      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.error || "Failed to update member")
      }

      setSuccess("Member updated successfully")
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update member")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => router.back()}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div>
          <h1 className="text-2xl font-bold">Edit Member</h1>
          <p className="text-muted-foreground">Member ID: {member.member_id}</p>
        </div>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {success && (
        <Alert className="border-green-200 bg-green-50">
          <AlertDescription className="text-green-800">{success}</AlertDescription>
        </Alert>
      )}

      <form onSubmit={handleSubmit}>
        <Tabs defaultValue="overview" className="w-full">
          <TabsList className="grid w-full grid-cols-6">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="personal">Personal</TabsTrigger>
            <TabsTrigger value="contact">Contact</TabsTrigger>
            <TabsTrigger value="employment">Employment</TabsTrigger>
            <TabsTrigger value="banking">Banking</TabsTrigger>
            <TabsTrigger value="nextofkin">Next of Kin</TabsTrigger>
          </TabsList>

          <TabsContent value="overview">
            <Card>
              <CardHeader>
                <CardTitle>Member Overview</CardTitle>
                <CardDescription>Complete member profile and membership information</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Profile Picture */}
                {member.profile_picture_url && (
                  <div className="flex flex-col items-center gap-4 pb-4 border-b">
                    <img
                      src={member.profile_picture_url}
                      alt={member.full_name || "Profile"}
                      className="w-32 h-32 rounded-full object-cover border-4 border-primary/20"
                    />
                    <div className="text-center">
                      <h3 className="text-xl font-semibold">{member.full_name}</h3>
                      <p className="text-sm text-muted-foreground">Member ID: {member.member_id}</p>
                    </div>
                  </div>
                )}

                {/* Key Information Grid */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Email</Label>
                    <p className="font-medium">{member.email || "Not provided"}</p>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Phone</Label>
                    <p className="font-medium">{member.phone || "Not provided"}</p>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Date of Birth</Label>
                    <p className="font-medium">
                      {member.date_of_birth
                        ? new Date(member.date_of_birth).toLocaleDateString("en-GB", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })
                        : "Not provided"}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Status</Label>
                    <p className="font-medium capitalize">{member.status}</p>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Address</Label>
                    <p className="font-medium">{member.address || "Not provided"}</p>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Occupation</Label>
                    <p className="font-medium">{member.occupation || "Not provided"}</p>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Employer</Label>
                    <p className="font-medium">{member.employer || "Not provided"}</p>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Monthly Income</Label>
                    <p className="font-medium">
                      {member.monthly_income
                        ? `₦${member.monthly_income.toLocaleString()}`
                        : "Not provided"}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Monthly Contribution</Label>
                    <p className="font-medium">
                      {member.monthly_contribution_amount
                        ? `₦${member.monthly_contribution_amount.toLocaleString()}`
                        : "Not set"}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Member Since</Label>
                    <p className="font-medium">
                      {member.created_at
                        ? new Date(member.created_at).toLocaleDateString("en-GB", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })
                        : "Unknown"}
                    </p>
                  </div>
                </div>

                {/* Next of Kin Section */}
                {(member.next_of_kin_name || member.next_of_kin_phone) && (
                  <div className="pt-4 border-t">
                    <h4 className="font-semibold mb-3">Next of Kin Details</h4>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <Label className="text-xs text-muted-foreground">Name</Label>
                        <p className="font-medium">{member.next_of_kin_name || "Not provided"}</p>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs text-muted-foreground">Phone</Label>
                        <p className="font-medium">{member.next_of_kin_phone || "Not provided"}</p>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs text-muted-foreground">Relationship</Label>
                        <p className="font-medium">{member.next_of_kin_relationship || "Not provided"}</p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Bank Details Section */}
                {(member.bank_account_number || member.bank_account_name) && (
                  <div className="pt-4 border-t">
                    <h4 className="font-semibold mb-3">Banking Information</h4>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <Label className="text-xs text-muted-foreground">Account Name</Label>
                        <p className="font-medium">{member.bank_account_name || "Not provided"}</p>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs text-muted-foreground">Account Number</Label>
                        <p className="font-medium">{member.bank_account_number || "Not provided"}</p>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs text-muted-foreground">Bank Code</Label>
                        <p className="font-medium">{member.bank_code || "Not provided"}</p>
                      </div>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="personal">
            <Card>
              <CardHeader>
                <CardTitle>Personal Information</CardTitle>
                <CardDescription>Update member's personal details</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>First Name</Label>
                    <Input
                      value={formData.first_name}
                      onChange={(e) => setFormData({ ...formData, first_name: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Last Name</Label>
                    <Input
                      value={formData.last_name}
                      onChange={(e) => setFormData({ ...formData, last_name: e.target.value })}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Date of Birth</Label>
                  <Input
                    type="date"
                    value={formData.date_of_birth}
                    onChange={(e) => setFormData({ ...formData, date_of_birth: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Status</Label>
                  <Select
                    value={formData.status}
                    onValueChange={(value) => setFormData({ ...formData, status: value })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="pending">Pending</SelectItem>
                      <SelectItem value="active">Active</SelectItem>
                      <SelectItem value="suspended">Suspended</SelectItem>
                      <SelectItem value="inactive">Inactive</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Monthly Contribution (NGN)</Label>
                  <Input
                    type="number"
                    value={formData.monthly_contribution_amount}
                    onChange={(e) => setFormData({ ...formData, monthly_contribution_amount: Number(e.target.value) })}
                  />
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="contact">
            <Card>
              <CardHeader>
                <CardTitle>Contact Information</CardTitle>
                <CardDescription>Update contact details</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label>Email</Label>
                  <Input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Phone</Label>
                  <Input value={formData.phone} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>Address</Label>
                  <Input
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  />
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="employment">
            <Card>
              <CardHeader>
                <CardTitle>Employment Information</CardTitle>
                <CardDescription>Update employment details</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label>Occupation</Label>
                  <Input
                    value={formData.occupation}
                    onChange={(e) => setFormData({ ...formData, occupation: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Employer</Label>
                  <Input
                    value={formData.employer}
                    onChange={(e) => setFormData({ ...formData, employer: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Monthly Income (₦)</Label>
                  <Input
                    type="number"
                    value={formData.monthly_income}
                    onChange={(e) => setFormData({ ...formData, monthly_income: Number(e.target.value) })}
                  />
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="banking">
            <Card>
              <CardHeader>
                <CardTitle>Banking Information</CardTitle>
                <CardDescription>Update bank account details</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label>Bank Account Name</Label>
                  <Input
                    value={formData.bank_account_name}
                    onChange={(e) => setFormData({ ...formData, bank_account_name: e.target.value })}
                    placeholder="Full name as on bank account"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Bank Account Number</Label>
                  <Input
                    value={formData.bank_account_number}
                    onChange={(e) => setFormData({ ...formData, bank_account_number: e.target.value })}
                    placeholder="10-digit account number"
                    maxLength={10}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Bank Code</Label>
                  <Input
                    value={formData.bank_code}
                    onChange={(e) => setFormData({ ...formData, bank_code: e.target.value })}
                    placeholder="Bank sort code"
                  />
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="nextofkin">
            <Card>
              <CardHeader>
                <CardTitle>Next of Kin</CardTitle>
                <CardDescription>Emergency contact information</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label>Full Name</Label>
                  <Input
                    value={formData.next_of_kin_name}
                    onChange={(e) => setFormData({ ...formData, next_of_kin_name: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Phone Number</Label>
                  <Input
                    value={formData.next_of_kin_phone}
                    onChange={(e) => setFormData({ ...formData, next_of_kin_phone: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Relationship</Label>
                  <Input
                    value={formData.next_of_kin_relationship}
                    onChange={(e) => setFormData({ ...formData, next_of_kin_relationship: e.target.value })}
                  />
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        <div className="flex justify-end gap-4 mt-6">
          <Button type="button" variant="outline" onClick={() => router.back()}>
            Cancel
          </Button>
          <Button type="submit" disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Save className="mr-2 h-4 w-4" />
                Save Changes
              </>
            )}
          </Button>
        </div>
      </form>
    </div>
  )
}
