"use client"

import type React from "react"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { MemberCustomFieldsInput } from "@/components/cooperative/member-custom-fields-input"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { CheckCircle, Copy, AlertTriangle } from "lucide-react"
import { toast } from "sonner"
import { canAddMember } from "@/lib/utils/feature-restrictions"
import type { SubscriptionPlan } from "@/lib/utils/subscription"
import Link from "next/link"

interface AddMemberFormProps {
  organizationId: string
  cooperativeId: string
  customFields: any[]
  subscriptionPlan: SubscriptionPlan
  currentMemberCount: number
}

interface CreatedMember {
  id: string
  member_id: string
  email: string
  invitationEmailSent: boolean
}

export function AddMemberForm({
  organizationId,
  cooperativeId,
  customFields,
  subscriptionPlan,
  currentMemberCount,
}: AddMemberFormProps) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [customData, setCustomData] = useState<Record<string, any>>({})
  const [createdMember, setCreatedMember] = useState<CreatedMember | null>(null)
  const [copied, setCopied] = useState(false)

  // Check if can add member based on subscription
  const memberLimitCheck = canAddMember(subscriptionPlan, currentMemberCount)

  console.log("[v0] Member limit check:", {
    subscriptionPlan,
    currentMemberCount,
    canAdd: memberLimitCheck.canAdd,
  })

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setLoading(true)
    setError("")

    const formData = new FormData(e.currentTarget)
    const data = {
      organization_id: organizationId,
      full_name: formData.get("fullName"),
      email: formData.get("email"),
      phone: formData.get("phone"),
      address: formData.get("address"),
      custom_data: customData,
    }

    try {
      const res = await fetch("/api/cooperative/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      })

      const result = await res.json()

      if (!res.ok) {
        throw new Error(result.error || "Failed to add member")
      }

      // Show success with credentials
      toast.success("Member added successfully!", {
        description: "A secure account setup link will be emailed to the member.",
        icon: <CheckCircle className="h-4 w-4 text-green-500" />,
      })
      
      setCreatedMember(result.member)
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  if (createdMember) return <Card className="max-w-xl"><CardHeader><CardTitle>Member added</CardTitle><CardDescription>A secure setup link lets the member choose their own password.</CardDescription></CardHeader><CardContent className="space-y-4"><p>Member ID: <strong>{createdMember.member_id}</strong></p><p>Email: {createdMember.email}</p><p>{createdMember.invitationEmailSent ? "The setup link has been emailed. It expires in one hour." : "Email delivery failed. Ask the member to use Forgot password with their Cooperative ID and email to request a new setup link."}</p><Button onClick={() => router.push("/auth/cooperative/members")}>View members</Button></CardContent></Card>

  return (
    <form onSubmit={handleSubmit} className="space-y-6 max-w-2xl">
      {!memberLimitCheck.canAdd && (
        <Alert variant="destructive" className="border-orange-200 bg-orange-50">
          <AlertTriangle className="h-4 w-4 text-orange-600" />
          <AlertTitle className="text-orange-800">Member Limit Reached</AlertTitle>
          <AlertDescription className="text-orange-700">
            {memberLimitCheck.message}
            <br />
            <Link href="/auth/cooperative/subscription" className="underline font-medium mt-2 inline-block">
              Upgrade your plan to add more members
            </Link>
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Basic Information</CardTitle>
          <CardDescription>Enter the member's basic details</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label htmlFor="fullName">Full Name *</Label>
            <Input id="fullName" name="fullName" required />
          </div>
          <div>
            <Label htmlFor="email">Email *</Label>
            <Input id="email" name="email" type="email" required />
          </div>
          <div>
            <Label htmlFor="phone">Phone</Label>
            <Input id="phone" name="phone" type="tel" />
          </div>
          <div>
            <Label htmlFor="address">Address</Label>
            <Input id="address" name="address" />
          </div>
        </CardContent>
      </Card>

      {customFields.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Additional Information</CardTitle>
            <CardDescription>Custom fields specific to your cooperative</CardDescription>
          </CardHeader>
          <CardContent>
            <MemberCustomFieldsInput fields={customFields} values={customData} onChange={(fieldName, value) => setCustomData(current => ({ ...current, [fieldName]: value }))} />
          </CardContent>
        </Card>
      )}

      {error && <p className="text-sm text-destructive">{error}</p>}

      <div className="flex gap-3">
        <Button type="submit" disabled={loading || !memberLimitCheck.canAdd}>
          {loading ? "Adding Member..." : !memberLimitCheck.canAdd ? "Member Limit Reached" : "Add Member"}
        </Button>
        <Button type="button" variant="outline" onClick={() => router.back()}>
          Cancel
        </Button>
      </div>
    </form>
  )
}

