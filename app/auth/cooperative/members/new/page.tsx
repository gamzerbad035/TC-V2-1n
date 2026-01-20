"use client"

import type React from "react"
import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { ArrowLeft, AlertCircle, Eye, EyeOff, Copy, Check, Loader2 } from "lucide-react"
import Link from "next/link"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { Switch } from "@/components/ui/switch"

export default function NewMemberPage() {
  const router = useRouter()
  const [isLoading, setIsLoading] = useState(false)
  const [isInitializing, setIsInitializing] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [customFields, setCustomFields] = useState<any[]>([])
  const [customFieldsData, setCustomFieldsData] = useState<Record<string, string>>({})
  const [useCustomPassword, setUseCustomPassword] = useState(false)
  const [customPassword, setCustomPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [copiedPassword, setCopiedPassword] = useState(false)
  const [orgData, setOrgData] = useState<{ orgId: string; cooperativeId: string } | null>(null)

  useEffect(() => {
    loadOrgAndCustomFields()
  }, [])

  const loadOrgAndCustomFields = async () => {
    try {
      const supabase = createClient()
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        router.push("/auth/login")
        return
      }

      const { data: orgAdmin, error: orgAdminError } = await supabase
        .from("organization_admins")
        .select("organization_id")
        .eq("user_id", user.id)
        .maybeSingle()

      console.log("[v0] Org admin check:", orgAdmin, "Error:", orgAdminError)

      let organizationId = orgAdmin?.organization_id

      if (!organizationId) {
        const { data: coopUser, error: coopUserError } = await supabase
          .from("cooperative_users")
          .select("organization_id")
          .eq("user_id", user.id)
          .in("role", ["admin", "cooperative_admin"])
          .maybeSingle()

        console.log("[v0] Coop user check:", coopUser, "Error:", coopUserError)
        organizationId = coopUser?.organization_id
      }

      if (!organizationId) {
        setError("Not an organization admin. Please contact your administrator.")
        setIsInitializing(false)
        return
      }

      const { data: organization, error: orgError } = await supabase
        .from("organizations")
        .select("cooperative_id")
        .eq("id", organizationId)
        .single()

      console.log("[v0] Organization:", organization, "Error:", orgError)

      if (!organization) {
        setError("Organization not found. Please contact your administrator.")
        setIsInitializing(false)
        return
      }

      setOrgData({
        orgId: organizationId,
        cooperativeId: organization.cooperative_id || "COOP",
      })

      const { data: fields } = await supabase
        .from("custom_member_fields")
        .select("*")
        .eq("organization_id", organizationId)
        .order("display_order")

      if (fields) {
        setCustomFields(fields)
      }
    } catch (err) {
      console.error("[v0] Error loading org data:", err)
      setError("Failed to load organization data")
    } finally {
      setIsInitializing(false)
    }
  }

  const generatePassword = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789"
    let password = ""
    for (let i = 0; i < 10; i++) {
      password += chars.charAt(Math.floor(Math.random() * chars.length))
    }
    return password
  }

  const copyPassword = async (password: string) => {
    await navigator.clipboard.writeText(password)
    setCopiedPassword(true)
    setTimeout(() => setCopiedPassword(false), 2000)
  }

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setIsLoading(true)
    setError(null)

    const formData = new FormData(e.currentTarget)
    const supabase = createClient()

    try {
      if (!orgData) {
        throw new Error("Organization data not loaded. Please refresh the page.")
      }

      const memberIdPrefix = orgData.cooperativeId.replace("COOP", "M")
      const randomSuffix = Math.floor(Math.random() * 100000)
        .toString()
        .padStart(5, "0")
      const memberId = `${memberIdPrefix}${randomSuffix}`

      const tempPassword = useCustomPassword && customPassword ? customPassword : generatePassword()

      const { data: member, error: insertError } = await supabase
        .from("members")
        .insert({
          organization_id: orgData.orgId,
          member_id: memberId,
          full_name: formData.get("full_name") as string,
          email: formData.get("email") as string,
          phone: formData.get("phone") as string,
          address: formData.get("address") as string,
          temporary_password: tempPassword,
          password_changed: false,
          status: "active",
          join_date: new Date().toISOString(),
        })
        .select()
        .single()

      if (insertError) throw insertError

      await supabase.from("member_wallets").insert({
        member_id: member.id,
        organization_id: orgData.orgId,
        balance: 0,
        total_deposits: 0,
        total_withdrawals: 0,
      })

      if (customFields.length > 0) {
        const customDataInserts = customFields
          .filter((field) => customFieldsData[field.id])
          .map((field) => ({
            member_id: member.id,
            field_id: field.id,
            field_value: customFieldsData[field.id],
          }))

        if (customDataInserts.length > 0) {
          const { error: customDataError } = await supabase.from("member_custom_data").insert(customDataInserts)

          if (customDataError) throw customDataError
        }
      }

      alert(
        `Member added successfully!\n\nMember ID: ${memberId}\nEmail: ${formData.get("email")}\nTemporary Password: ${tempPassword}\n\nPlease save these credentials and share them with the member.`,
      )

      router.push("/auth/cooperative/members")
    } catch (error) {
      console.error("[v0] Error adding member:", error)
      setError(error instanceof Error ? error.message : "Failed to add member")
    } finally {
      setIsLoading(false)
    }
  }

  const renderCustomField = (field: any) => {
    const value = customFieldsData[field.id] || ""

    switch (field.field_type) {
      case "text":
      case "email":
      case "phone":
        return (
          <Input
            type={field.field_type}
            value={value}
            onChange={(e) => setCustomFieldsData({ ...customFieldsData, [field.id]: e.target.value })}
            required={field.is_required}
            placeholder={field.field_name}
          />
        )
      case "number":
        return (
          <Input
            type="number"
            value={value}
            onChange={(e) => setCustomFieldsData({ ...customFieldsData, [field.id]: e.target.value })}
            required={field.is_required}
            placeholder={field.field_name}
          />
        )
      case "date":
        return (
          <Input
            type="date"
            value={value}
            onChange={(e) => setCustomFieldsData({ ...customFieldsData, [field.id]: e.target.value })}
            required={field.is_required}
          />
        )
      case "dropdown":
        return (
          <Select value={value} onValueChange={(val) => setCustomFieldsData({ ...customFieldsData, [field.id]: val })}>
            <SelectTrigger>
              <SelectValue placeholder={`Select ${field.field_name}`} />
            </SelectTrigger>
            <SelectContent>
              {field.field_options?.map((option: string) => (
                <SelectItem key={option} value={option}>
                  {option}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )
      case "textarea":
        return (
          <Textarea
            value={value}
            onChange={(e) => setCustomFieldsData({ ...customFieldsData, [field.id]: e.target.value })}
            required={field.is_required}
            placeholder={field.field_name}
            rows={3}
          />
        )
      case "checkbox":
        return (
          <div className="flex items-center space-x-2">
            <input
              type="checkbox"
              checked={value === "true"}
              onChange={(e) => setCustomFieldsData({ ...customFieldsData, [field.id]: e.target.checked.toString() })}
              className="h-4 w-4"
            />
            <span className="text-sm">{field.field_name}</span>
          </div>
        )
      default:
        return null
    }
  }

  if (isInitializing) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4" />
          <p>Loading...</p>
        </div>
      </div>
    )
  }

  if (!orgData && error) {
    return (
      <div className="min-h-screen bg-background p-6">
        <div className="container mx-auto max-w-2xl">
          <Link href="/auth/cooperative/members">
            <Button variant="ghost" size="sm" className="mb-6">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Members
            </Button>
          </Link>
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="container mx-auto max-w-2xl">
        <Link href="/auth/cooperative/members">
          <Button variant="ghost" size="sm" className="mb-6">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Members
          </Button>
        </Link>

        <Card>
          <CardHeader>
            <CardTitle>Add New Member</CardTitle>
            <CardDescription>Register a new member to your cooperative</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="full_name">Full Name *</Label>
                  <Input id="full_name" name="full_name" required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email">Email *</Label>
                  <Input id="email" name="email" type="email" required />
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="phone">Phone Number *</Label>
                  <Input id="phone" name="phone" type="tel" required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="address">Address</Label>
                  <Input id="address" name="address" />
                </div>
              </div>

              <div className="space-y-4 rounded-lg border p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <Label className="text-base font-medium">Member Password</Label>
                    <p className="text-sm text-muted-foreground">Set a custom password or auto-generate one</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Label htmlFor="custom-password-toggle" className="text-sm">
                      Set Custom Password
                    </Label>
                    <Switch
                      id="custom-password-toggle"
                      checked={useCustomPassword}
                      onCheckedChange={setUseCustomPassword}
                    />
                  </div>
                </div>

                {useCustomPassword ? (
                  <div className="space-y-2">
                    <Label htmlFor="custom_password">Custom Password *</Label>
                    <div className="relative">
                      <Input
                        id="custom_password"
                        type={showPassword ? "text" : "password"}
                        value={customPassword}
                        onChange={(e) => setCustomPassword(e.target.value)}
                        placeholder="Enter password for member"
                        required={useCustomPassword}
                        minLength={6}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="absolute right-8 top-0 h-full"
                        onClick={() => setShowPassword(!showPassword)}
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="absolute right-0 top-0 h-full"
                        onClick={() => copyPassword(customPassword)}
                        disabled={!customPassword}
                      >
                        {copiedPassword ? <Check className="h-4 w-4 text-green-500" /> : <Copy className="h-4 w-4" />}
                      </Button>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Minimum 6 characters. Share this password securely with the member.
                    </p>
                  </div>
                ) : (
                  <Alert>
                    <AlertDescription>
                      A secure temporary password will be automatically generated for this member. You'll see it after
                      adding the member - make sure to save it!
                    </AlertDescription>
                  </Alert>
                )}
              </div>

              {customFields.length > 0 && (
                <div className="space-y-4 border-t pt-4">
                  <h3 className="font-semibold text-foreground">Additional Information</h3>
                  {customFields.map((field) => (
                    <div key={field.id} className="space-y-2">
                      <Label>
                        {field.field_name}
                        {field.is_required && <span className="text-destructive"> *</span>}
                      </Label>
                      {renderCustomField(field)}
                    </div>
                  ))}
                </div>
              )}

              {error && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              <div className="flex gap-4">
                <Button type="submit" disabled={isLoading} className="flex-1">
                  {isLoading ? "Adding Member..." : "Add Member"}
                </Button>
                <Link href="/auth/cooperative/members" className="flex-1">
                  <Button type="button" variant="outline" className="w-full bg-transparent">
                    Cancel
                  </Button>
                </Link>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
