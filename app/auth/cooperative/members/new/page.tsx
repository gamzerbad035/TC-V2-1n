"use client"

import type React from "react"
import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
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
import { getCooperativeSession } from "@/lib/cooperative-auth"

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
      const session = await getCooperativeSession()

      if (!session || !session.organizationId) {
        router.push("/auth/cooperative/login")
        return
      }

      const orgResponse = await fetch(`/api/cooperative/organization?org_id=${session.organizationId}`)
      if (!orgResponse.ok) {
        throw new Error("Failed to load organization")
      }

      const org = await orgResponse.json()
      setOrgData({
        orgId: session.organizationId,
        cooperativeId: org.cooperative_id || "COOP",
      })

      const fieldsResponse = await fetch(
        `/api/cooperative/custom-fields?org_id=${session.organizationId}`,
      )
      if (fieldsResponse.ok) {
        const fields = await fieldsResponse.json()
        setCustomFields(fields || [])
      }
    } catch (err) {
      console.error("Error loading org data:", err)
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

    try {
      if (!orgData) {
        throw new Error("Organization data not loaded. Please refresh the page.")
      }

      const firstName = (formData.get("first_name") as string)?.trim() || ""
      const lastName = (formData.get("last_name") as string)?.trim() || ""
      const email = (formData.get("email") as string)?.trim().toLowerCase() || ""
      const phone = (formData.get("phone") as string)?.trim() || ""

      const tempPassword = useCustomPassword && customPassword ? customPassword : generatePassword()

      // Call API to create member
      const response = await fetch("/api/cooperative/members/create", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId: orgData.orgId,
          firstName,
          lastName,
          email,
          phone,
          address: (formData.get("address") as string)?.trim() || "",
          password: tempPassword,
          customFields: customFieldsData,
        }),
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || "Failed to create member")
      }

      alert(
        `Member added successfully!\n\nMember ID: ${result.memberId}\nEmail: ${email}\nTemporary Password: ${tempPassword}\n\nPlease save these credentials and share them with the member.`,
      )

      router.push("/auth/cooperative/members")
    } catch (error) {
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
                  <Label htmlFor="first_name">First Name *</Label>
                  <Input id="first_name" name="first_name" required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="last_name">Last Name *</Label>
                  <Input id="last_name" name="last_name" required />
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="email">Email *</Label>
                  <Input id="email" name="email" type="email" required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="phone">Phone Number *</Label>
                  <Input id="phone" name="phone" type="tel" required />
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
