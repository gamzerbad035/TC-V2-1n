"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Checkbox } from "@/components/ui/checkbox"
import { Textarea } from "@/components/ui/textarea"
import { Plus, Trash2, GripVertical, Save } from "lucide-react"
import { useToast } from "@/hooks/use-toast"

type CustomField = {
  id?: string
  field_name: string
  field_type: string
  field_label: string
  is_required: boolean
  options?: string[]
  placeholder?: string
  display_order: number
}

type CustomFieldsManagerProps = {
  organizationId: string
  initialFields: CustomField[]
}

const FIELD_TYPES = [
  { value: "text", label: "Text" },
  { value: "number", label: "Number" },
  { value: "email", label: "Email" },
  { value: "phone", label: "Phone" },
  { value: "date", label: "Date" },
  { value: "select", label: "Dropdown" },
  { value: "checkbox", label: "Checkbox" },
  { value: "textarea", label: "Long Text" },
]

export function CustomFieldsManager({ organizationId, initialFields }: CustomFieldsManagerProps) {
  const [fields, setFields] = useState<CustomField[]>(initialFields)
  const [isSaving, setIsSaving] = useState(false)
  const { toast } = useToast()

  const addField = () => {
    const newField: CustomField = {
      field_name: "",
      field_type: "text",
      field_label: "",
      is_required: false,
      display_order: fields.length,
    }
    setFields([...fields, newField])
  }

  const removeField = (index: number) => {
    setFields(fields.filter((_, i) => i !== index))
  }

  const updateField = (index: number, updates: Partial<CustomField>) => {
    const newFields = [...fields]
    newFields[index] = { ...newFields[index], ...updates }
    setFields(newFields)
  }

  const saveFields = async () => {
    setIsSaving(true)
    try {
      // Validate fields
      for (const field of fields) {
        if (!field.field_name || !field.field_label) {
          toast({
            title: "Validation Error",
            description: "All fields must have a name and label",
            variant: "destructive",
          })
          setIsSaving(false)
          return
        }
      }

      const response = await fetch("/api/cooperative/custom-fields", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId,
          fields,
        }),
      })

      if (!response.ok) {
        throw new Error("Failed to save fields")
      }

      toast({
        title: "Success",
        description: "Custom fields saved successfully",
      })
    } catch (error) {
      console.error("[v0] Error saving fields:", error)
      toast({
        title: "Error",
        description: "Failed to save custom fields",
        variant: "destructive",
      })
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-xl font-semibold">Field Configuration</h2>
          <p className="text-sm text-muted-foreground">Add and configure custom fields for member profiles</p>
        </div>
        <Button onClick={addField}>
          <Plus className="w-4 h-4 mr-2" />
          Add Field
        </Button>
      </div>

      {fields.length === 0 ? (
        <Card className="p-12 text-center">
          <p className="text-muted-foreground mb-4">No custom fields defined yet</p>
          <Button onClick={addField} variant="outline">
            <Plus className="w-4 h-4 mr-2" />
            Add Your First Field
          </Button>
        </Card>
      ) : (
        <div className="space-y-4">
          {fields.map((field, index) => (
            <Card key={index} className="p-4">
              <div className="flex gap-4">
                <div className="flex items-center">
                  <GripVertical className="w-5 h-5 text-muted-foreground cursor-grab" />
                </div>

                <div className="flex-1 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div>
                    <Label>Field Label</Label>
                    <Input
                      value={field.field_label}
                      onChange={(e) => updateField(index, { field_label: e.target.value })}
                      placeholder="e.g., Date of Birth"
                    />
                  </div>

                  <div>
                    <Label>Field Name</Label>
                    <Input
                      value={field.field_name}
                      onChange={(e) =>
                        updateField(index, {
                          field_name: e.target.value.toLowerCase().replace(/\s+/g, "_"),
                        })
                      }
                      placeholder="e.g., date_of_birth"
                    />
                  </div>

                  <div>
                    <Label>Field Type</Label>
                    <Select
                      value={field.field_type}
                      onValueChange={(value) => updateField(index, { field_type: value })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {FIELD_TYPES.map((type) => (
                          <SelectItem key={type.value} value={type.value}>
                            {type.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label>Placeholder</Label>
                    <Input
                      value={field.placeholder || ""}
                      onChange={(e) => updateField(index, { placeholder: e.target.value })}
                      placeholder="Optional hint text"
                    />
                  </div>

                  {field.field_type === "select" && (
                    <div className="md:col-span-2">
                      <Label>Options (comma-separated)</Label>
                      <Textarea
                        value={field.options?.join(", ") || ""}
                        onChange={(e) =>
                          updateField(index, {
                            options: e.target.value
                              .split(",")
                              .map((o) => o.trim())
                              .filter((o) => o),
                          })
                        }
                        placeholder="Option 1, Option 2, Option 3"
                        rows={2}
                      />
                    </div>
                  )}

                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id={`required-${index}`}
                      checked={field.is_required}
                      onCheckedChange={(checked) => updateField(index, { is_required: !!checked })}
                    />
                    <Label htmlFor={`required-${index}`}>Required field</Label>
                  </div>
                </div>

                <div className="flex items-start">
                  <Button variant="ghost" size="icon" onClick={() => removeField(index)}>
                    <Trash2 className="w-4 h-4 text-destructive" />
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {fields.length > 0 && (
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setFields(initialFields)}>
            Reset
          </Button>
          <Button onClick={saveFields} disabled={isSaving}>
            <Save className="w-4 h-4 mr-2" />
            {isSaving ? "Saving..." : "Save Fields"}
          </Button>
        </div>
      )}
    </div>
  )
}
