"use client"

import { useState, useEffect } from "react"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { X } from "lucide-react"

type ServiceDialogProps = {
  isOpen: boolean
  onClose: () => void
  onSave: (service: any) => void
  service: any | null
  organizationId: string
}

export function ServiceDialog({ isOpen, onClose, onSave, service, organizationId }: ServiceDialogProps) {
  const [formData, setFormData] = useState({
    service_name: "",
    category: "loan",
    description: "",
    price: "",
    interest_rate: "",
    repayment_period_months: "",
    eligibility_rules: "",
    application_instructions: "",
    required_documents: [] as string[],
    status: "active",
  })

  const [imageUrl, setImageUrl] = useState("")
  const [documentInput, setDocumentInput] = useState("")
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (service) {
      setFormData({
        service_name: service.service_name || "",
        category: service.category || "loan",
        description: service.description || "",
        price: service.price?.toString() || "",
        interest_rate: service.interest_rate?.toString() || "",
        repayment_period_months: service.repayment_period_months?.toString() || "",
        eligibility_rules: service.eligibility_rules || "",
        application_instructions: service.application_instructions || "",
        required_documents: service.required_documents || [],
        status: service.status || "active",
      })
      setImageUrl(service.image_url || "")
    } else {
      setFormData({
        service_name: "",
        category: "loan",
        description: "",
        price: "",
        interest_rate: "",
        repayment_period_months: "",
        eligibility_rules: "",
        application_instructions: "",
        required_documents: [],
        status: "active",
      })
      setImageUrl("")
    }
    setDocumentInput("")
  }, [service, isOpen])

  const addDocument = () => {
    if (documentInput.trim()) {
      setFormData({
        ...formData,
        required_documents: [...formData.required_documents, documentInput.trim()],
      })
      setDocumentInput("")
    }
  }

  const removeDocument = (index: number) => {
    setFormData({
      ...formData,
      required_documents: formData.required_documents.filter((_, i) => i !== index),
    })
  }

  const handleSave = async () => {
    if (!formData.service_name.trim()) {
      alert("Service name is required")
      return
    }

    setSaving(true)
    try {
      // Map form fields to match database schema exactly
      const serviceData = {
        service_name: formData.service_name.trim(),
        service_type: formData.category, // Map category to service_type
        description: formData.description?.trim() || null,
        requirements: formData.required_documents.length > 0 ? formData.required_documents : null,
        interest_rate: formData.interest_rate ? Number.parseFloat(formData.interest_rate) : null,
        max_amount: formData.price ? Number.parseFloat(formData.price) : null,
        min_amount: null, // Can be added to form if needed
        duration_months: formData.repayment_period_months ? Number.parseInt(formData.repayment_period_months) : null,
        processing_fee: null, // Can be added to form if needed
        status: formData.status,
        requires_approval: true,
        auto_approve_limit: null,
        images: imageUrl ? [imageUrl] : [], // Send as array for consistency with API
      }
      
      console.log("[v0] Service dialog submitting data:", serviceData)
      await onSave(serviceData)
    } catch (error) {
      console.error("[v0] Error in service dialog:", error)
      alert("Failed to save service. Please try again.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{service ? "Edit Service" : "Create New Service"}</DialogTitle>
        </DialogHeader>

        <Tabs defaultValue="basic" className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="basic">Basic Info</TabsTrigger>
            <TabsTrigger value="details">Details & Terms</TabsTrigger>
            <TabsTrigger value="requirements">Requirements</TabsTrigger>
          </TabsList>

          <TabsContent value="basic" className="space-y-4">
            <div>
              <Label>Service Image URL</Label>
              <Input
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://example.com/image.jpg"
                className="mt-1"
              />
              {imageUrl && (
                <div className="relative mt-2">
                  <img
                    src={imageUrl || "/placeholder.svg"}
                    alt="Service preview"
                    className="h-48 w-full rounded-lg object-cover"
                    onError={(e) => {
                      ;(e.target as HTMLImageElement).src = "/customer-service-interaction.png"
                    }}
                  />
                  <Button
                    type="button"
                    variant="destructive"
                    size="icon"
                    className="absolute right-2 top-2"
                    onClick={() => setImageUrl("")}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              )}
              <p className="text-xs text-muted-foreground mt-1">Enter a URL to an image for this service (optional)</p>
            </div>

            <div>
              <Label>Service Name *</Label>
              <Input
                value={formData.service_name}
                onChange={(e) => setFormData({ ...formData, service_name: e.target.value })}
                placeholder="e.g., Car Loan, House Loan"
              />
            </div>

            <div>
              <Label>Category *</Label>
              <Select
                value={formData.category}
                onValueChange={(value) => setFormData({ ...formData, category: value })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="loan">Loan</SelectItem>
                  <SelectItem value="savings">Savings</SelectItem>
                  <SelectItem value="investment">Investment</SelectItem>
                  <SelectItem value="insurance">Insurance</SelectItem>
                  <SelectItem value="asset">Asset (Car, House, Land, Gadget)</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label>Description</Label>
              <Textarea
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Describe this service in detail..."
                rows={4}
              />
            </div>

            <div>
              <Label>Status</Label>
              <Select value={formData.status} onValueChange={(value) => setFormData({ ...formData, status: value })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </TabsContent>

          <TabsContent value="details" className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Price (₦)</Label>
                <Input
                  type="number"
                  value={formData.price}
                  onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                  placeholder="e.g., 500000"
                />
              </div>

              <div>
                <Label>Interest Rate (%)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={formData.interest_rate}
                  onChange={(e) => setFormData({ ...formData, interest_rate: e.target.value })}
                  placeholder="e.g., 5.5"
                />
              </div>

              <div className="col-span-2">
                <Label>Repayment Period (Months)</Label>
                <Input
                  type="number"
                  value={formData.repayment_period_months}
                  onChange={(e) => setFormData({ ...formData, repayment_period_months: e.target.value })}
                  placeholder="e.g., 24"
                />
              </div>
            </div>

            <div>
              <Label>Eligibility Rules</Label>
              <Textarea
                value={formData.eligibility_rules}
                onChange={(e) => setFormData({ ...formData, eligibility_rules: e.target.value })}
                placeholder="Who is eligible for this service?"
                rows={3}
              />
            </div>

            <div>
              <Label>How to Apply</Label>
              <Textarea
                value={formData.application_instructions}
                onChange={(e) => setFormData({ ...formData, application_instructions: e.target.value })}
                placeholder="Instructions for members on how to apply..."
                rows={3}
              />
            </div>
          </TabsContent>

          <TabsContent value="requirements" className="space-y-4">
            <div>
              <Label>Required Documents</Label>
              <div className="mb-2 flex gap-2">
                <Input
                  value={documentInput}
                  onChange={(e) => setDocumentInput(e.target.value)}
                  placeholder="Add a required document..."
                  onKeyPress={(e) => e.key === "Enter" && (e.preventDefault(), addDocument())}
                />
                <Button type="button" onClick={addDocument}>
                  Add
                </Button>
              </div>
              <div className="space-y-2">
                {formData.required_documents.map((doc, index) => (
                  <div key={index} className="flex items-center justify-between rounded bg-muted p-2">
                    <span className="text-sm">{doc}</span>
                    <Button variant="ghost" size="sm" onClick={() => removeDocument(index)}>
                      Remove
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          </TabsContent>
        </Tabs>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={!formData.service_name || saving}>
            {saving ? "Saving..." : service ? "Update" : "Create"} Service
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
