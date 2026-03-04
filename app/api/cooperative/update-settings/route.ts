import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"

export async function POST(req: NextRequest) {
  try {
    const supabase = createAdminClient()
    const body = await req.json()

    const { organizationId, ...updateData } = body

    console.log("[v0] Updating organization settings for:", organizationId)
    console.log("[v0] Update data received:", updateData)

    // Filter out null, undefined, and empty string values, but keep false and 0
    const cleanedData: Record<string, any> = {}
    for (const [key, value] of Object.entries(updateData)) {
      if (value !== null && value !== undefined && value !== "") {
        // Handle allowed_loan_types as an array
        if (key === "allowed_loan_types") {
          cleanedData[key] = Array.isArray(value) ? value : [value]
        } else {
          cleanedData[key] = value
        }
      }
    }

    // Remove branding fields if they're in the update data (clean operation)
    const fieldsToRemove = ["branding", "logo_url", "theme_color"]
    for (const field of fieldsToRemove) {
      if (field in cleanedData) {
        delete cleanedData[field]
      }
    }

    console.log("[v0] Cleaned update data:", cleanedData)

    const { data, error } = await supabase
      .from("organizations")
      .update({
        ...cleanedData,
        updated_at: new Date().toISOString(),
      })
      .eq("id", organizationId)
      .select()
      .single()

    if (error) {
      console.error("[v0] Update error:", error)
      return NextResponse.json(
        { 
          error: error.message,
          code: error.code,
          details: process.env.NODE_ENV === "development" ? error : undefined
        }, 
        { status: 500 }
      )
    }

    console.log("[v0] Organization settings updated successfully")
    return NextResponse.json({ success: true, data })
  } catch (error: any) {
    console.error("[v0] Settings update error:", error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
