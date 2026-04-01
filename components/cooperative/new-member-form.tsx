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

interface NewMemberFormProps {
  organizationId: string
}

export function NewMemberForm({ organizationId }: NewMemberFormProps) {
  const router = useRouter()
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [customFieldsData, setCustomFieldsData] = useState<Record<string, string>>({})
  const [useCustomPassword, setUseCustomPassword] = useState(false)
  const [customPassword, setCustomPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [copiedPassword, setCopiedPassword] = useState(false)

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
      const firstName = (formData.get("first_name") as string)?.trim() || ""
      const lastName = (formData.get("last_name") as string)?.trim() || ""
      const email = (formData.get("email") as string)?.trim().toLowerCase() || ""
      const phone = (formData.get("phone") as string)?.trim() || ""
      const address = (formData.get("address") as string)?.trim() || ""

      if (!firstName || !lastName || !email || !phone) {
        throw new Error("Please fill in all required fields")
      }

      const tempPassword = useCustomPassword && customPassword ? customPassword : generatePassword()

      // Call API to create member
      const response = await fetch("/api/cooperative/members/create", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId,
          firstName,
          lastName,
          email,
          phone,
          address,
          password: tempPassword,
          customFields: customFieldsData,
        }),
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || "Failed to create member")
      }

      // Show success message with credentials
      alert(
        `Member added successfully!\n\nMember ID: ${result.memberId}\nEmail: ${email}\nTemporary Password: ${tempPassword}\n\nPlease save these credentials and share them securely with the member.`,
      )

      router.push("/auth/cooperative/members")
    } catch (error) {
      setError(error instanceof Error ? error.message : "Failed to add member")
    } finally {
      setIsLoading(false)
    }
  }

  return (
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
              <Input id="first_name" name="first_name" placeholder="John" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="last_name">Last Name *</Label>
              <Input id="last_name" name="last_name" placeholder="Doe" required />
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="email">Email *</Label>
              <Input id="email" name="email" type="email" placeholder="john@example.com" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="phone">Phone Number *</Label>
              <Input id="phone" name="phone" type="tel" placeholder="+234 800 000 0000" required />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="address">Address</Label>
            <Input id="address" name="address" placeholder="123 Main Street" />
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
                  A secure temporary password will be automatically generated for this member. You&apos;ll see it after
                  adding the member - make sure to save it!
                </AlertDescription>
              </Alert>
            )}
          </div>

          {error && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <div className="flex gap-4">
            <Button type="submit" disabled={isLoading} className="flex-1">
              {isLoading ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Adding Member...
                </>
              ) : (
                "Add Member"
              )}
            </Button>
            <Link href="/auth/cooperative/members" className="flex-1">
              <Button type="button" variant="outline" className="w-full">
                Cancel
              </Button>
            </Link>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
