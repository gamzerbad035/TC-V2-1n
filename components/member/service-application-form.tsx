"use client"

import type React from "react"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { useToast } from "@/hooks/use-toast"
import { CheckCircle2, AlertCircle } from "lucide-react"

type ServiceApplicationFormProps = {
  service: any
  member: any
  customFields: any[]
}

export function ServiceApplicationForm({ service, member, customFields }: ServiceApplicationFormProps) {
  const router = useRouter()
  const { toast } = useToast()
  const [loading, setLoading] = useState(false)
  const [formData, setFormData] = useState({
    requested_amount: "",
    purpose: "",
    additional_notes: "",
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    try {
      // Validate amount
      const amount = Number.parseFloat(formData.requested_amount)
      if (service.min_amount && amount < service.min_amount) {
        throw new Error(`Minimum amount is ₦${service.min_amount.toLocaleString()}`)
      }
      if (service.max_amount && amount > service.max_amount) {
        throw new Error(`Maximum amount is ₦${service.max_amount.toLocaleString()}`)
      }

      const response = await fetch("/api/member/apply-service", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serviceId: service.id,
          memberId: member.id,
          organizationId: member.organization_id,
          requestedAmount: amount,
          purpose: formData.purpose,
          additionalNotes: formData.additional_notes,
        }),
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || "Application failed")
      }

      toast({
        title: "Application Submitted",
        description: "Your application has been submitted successfully",
      })

      router.push("/member/applications")
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Service Details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-sm text-muted-foreground">Service Type</p>
              <p className="font-medium capitalize">{service.service_type}</p>
            </div>
            {service.interest_rate && (
              <div>
                <p className="text-sm text-muted-foreground">Interest Rate</p>
                <p className="font-medium">{service.interest_rate}%</p>
              </div>
            )}
            {service.min_amount && (
              <div>
                <p className="text-sm text-muted-foreground">Minimum Amount</p>
                <p className="font-medium">₦{service.min_amount.toLocaleString()}</p>
              </div>
            )}
            {service.max_amount && (
              <div>
                <p className="text-sm text-muted-foreground">Maximum Amount</p>
                <p className="font-medium">₦{service.max_amount.toLocaleString()}</p>
              </div>
            )}
            {service.duration_months && (
              <div>
                <p className="text-sm text-muted-foreground">Duration</p>
                <p className="font-medium">{service.duration_months} months</p>
              </div>
            )}
            {service.processing_fee && (
              <div>
                <p className="text-sm text-muted-foreground">Processing Fee</p>
                <p className="font-medium">₦{service.processing_fee.toLocaleString()}</p>
              </div>
            )}
          </div>

          {service.description && (
            <div>
              <p className="text-sm text-muted-foreground">Description</p>
              <p className="text-sm">{service.description}</p>
            </div>
          )}

          {service.requirements && service.requirements.length > 0 && (
            <div>
              <p className="text-sm text-muted-foreground mb-2">Requirements</p>
              <ul className="space-y-1">
                {service.requirements.map((req: string, index: number) => (
                  <li key={index} className="flex items-center gap-2 text-sm">
                    <CheckCircle2 className="w-4 h-4 text-green-600" />
                    {req}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {service.requires_approval && (
            <Alert>
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>This service requires admin approval before processing</AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Application Form</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label>Requested Amount (₦) *</Label>
              <Input
                type="number"
                step="0.01"
                value={formData.requested_amount}
                onChange={(e) => setFormData({ ...formData, requested_amount: e.target.value })}
                placeholder="Enter amount"
                required
              />
              {service.min_amount && service.max_amount && (
                <p className="text-xs text-muted-foreground mt-1">
                  Between ₦{service.min_amount.toLocaleString()} and ₦{service.max_amount.toLocaleString()}
                </p>
              )}
            </div>

            <div>
              <Label>Purpose *</Label>
              <Textarea
                value={formData.purpose}
                onChange={(e) => setFormData({ ...formData, purpose: e.target.value })}
                placeholder="Briefly describe the purpose of this application"
                rows={3}
                required
              />
            </div>

            <div>
              <Label>Additional Notes</Label>
              <Textarea
                value={formData.additional_notes}
                onChange={(e) => setFormData({ ...formData, additional_notes: e.target.value })}
                placeholder="Any additional information you'd like to provide"
                rows={3}
              />
            </div>

            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => router.back()} className="flex-1">
                Cancel
              </Button>
              <Button type="submit" disabled={loading} className="flex-1">
                {loading ? "Submitting..." : "Submit Application"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
