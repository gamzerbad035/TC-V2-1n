import { createServerClient } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

export async function POST(request: Request) {
  try {
    const supabase = await createServerClient()
    const { organizationId, fields } = await request.json()

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Verify user is admin of this organization
    const { data: adminCheck } = await supabase
      .from("organization_admins")
      .select("id")
      .eq("user_id", user.id)
      .eq("organization_id", organizationId)
      .single()

    if (!adminCheck) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Delete existing fields
    await supabase.from("custom_member_fields").delete().eq("organization_id", organizationId)

    // Insert new fields
    if (fields.length > 0) {
      const fieldsToInsert = fields.map((field: any, index: number) => ({
        organization_id: organizationId,
        field_name: field.field_name,
        field_type: field.field_type,
        field_label: field.field_label,
        is_required: field.is_required,
        options: field.options || null,
        placeholder: field.placeholder || null,
        display_order: index,
      }))

      const { error: insertError } = await supabase.from("custom_member_fields").insert(fieldsToInsert)

      if (insertError) {
        console.error("[v0] Error inserting fields:", insertError)
        return NextResponse.json({ error: "Failed to save fields" }, { status: 500 })
      }
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[v0] Error in custom fields API:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
