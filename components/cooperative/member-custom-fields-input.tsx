"use client"

import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Checkbox } from "@/components/ui/checkbox"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

type CustomField = {
  id: string
  field_name: string
  field_type: string
  field_label: string
  is_required: boolean
  options?: string[]
  placeholder?: string
}

type MemberCustomFieldsInputProps = {
  fields: CustomField[]
  values: Record<string, any>
  onChange: (fieldName: string, value: any) => void
  errors?: Record<string, string>
}

export function MemberCustomFieldsInput({ fields, values, onChange, errors = {} }: MemberCustomFieldsInputProps) {
  if (fields.length === 0) return null

  return (
    <div className="space-y-4">
      <div className="border-t pt-4">
        <h3 className="text-lg font-semibold mb-4">Additional Information</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {fields.map((field) => (
            <div key={field.id} className={field.field_type === "textarea" ? "md:col-span-2" : ""}>
              <Label>
                {field.field_label}
                {field.is_required && <span className="text-destructive ml-1">*</span>}
              </Label>

              {field.field_type === "text" && (
                <Input
                  value={values[field.field_name] || ""}
                  onChange={(e) => onChange(field.field_name, e.target.value)}
                  placeholder={field.placeholder}
                  required={field.is_required}
                />
              )}

              {field.field_type === "number" && (
                <Input
                  type="number"
                  value={values[field.field_name] || ""}
                  onChange={(e) => onChange(field.field_name, e.target.value)}
                  placeholder={field.placeholder}
                  required={field.is_required}
                />
              )}

              {field.field_type === "email" && (
                <Input
                  type="email"
                  value={values[field.field_name] || ""}
                  onChange={(e) => onChange(field.field_name, e.target.value)}
                  placeholder={field.placeholder}
                  required={field.is_required}
                />
              )}

              {field.field_type === "phone" && (
                <Input
                  type="tel"
                  value={values[field.field_name] || ""}
                  onChange={(e) => onChange(field.field_name, e.target.value)}
                  placeholder={field.placeholder}
                  required={field.is_required}
                />
              )}

              {field.field_type === "date" && (
                <Input
                  type="date"
                  value={values[field.field_name] || ""}
                  onChange={(e) => onChange(field.field_name, e.target.value)}
                  required={field.is_required}
                />
              )}

              {field.field_type === "textarea" && (
                <Textarea
                  value={values[field.field_name] || ""}
                  onChange={(e) => onChange(field.field_name, e.target.value)}
                  placeholder={field.placeholder}
                  required={field.is_required}
                  rows={3}
                />
              )}

              {field.field_type === "select" && (
                <Select
                  value={values[field.field_name] || ""}
                  onValueChange={(value) => onChange(field.field_name, value)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={field.placeholder || "Select..."} />
                  </SelectTrigger>
                  <SelectContent>
                    {field.options?.map((option) => (
                      <SelectItem key={option} value={option}>
                        {option}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {field.field_type === "checkbox" && (
                <div className="flex items-center space-x-2 pt-2">
                  <Checkbox
                    id={field.field_name}
                    checked={values[field.field_name] || false}
                    onCheckedChange={(checked) => onChange(field.field_name, checked)}
                  />
                  <Label htmlFor={field.field_name} className="font-normal">
                    {field.placeholder || "Check if applicable"}
                  </Label>
                </div>
              )}

              {errors[field.field_name] && <p className="text-sm text-destructive mt-1">{errors[field.field_name]}</p>}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
