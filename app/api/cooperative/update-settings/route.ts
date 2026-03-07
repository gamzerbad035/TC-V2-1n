import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"

// Define the allowed columns that exist in the organizations table
const ALLOWED_ORGANIZATION_COLUMNS = [
  // Core fields
  "name",
  "email",
  "phone",
  "address",
  "slug",
  "status",
  "registration_number",
  
  // Subscription fields
  "subscription_plan",
  "subscription_status",
  "subscription_tier",
  "subscription_start_date",
  "subscription_end_date",
  
  // Contact & notification fields
  "notification_email",
  "notification_phone",
  "email_alerts_enabled",
  "sms_alerts_enabled",
  
  // Bank account fields
  "manual_account_name",
  "manual_account_number",
  "manual_bank_name",
  "manual_bank_code",
  
  // Workflow settings - stored as array
  "allowed_loan_types",
]

export async function POST(req: NextRequest) {
  try {
    const supabase = createAdminClient()
    const body = await req.json()

    const { organizationId, ...updateData } = body

    console.log("[v0] Updating organization settings for:", organizationId)
    console.log("[v0] Update data received:", Object.keys(updateData))

    // Filter to only include columns that exist in the database schema
    const cleanedData: Record<string, any> = {}
    for (const [key, value] of Object.entries(updateData)) {
      // Only include if it's an allowed column and has a value (not null/undefined/empty string)
      // But keep false and 0 values
      if (ALLOWED_ORGANIZATION_COLUMNS.includes(key) && value !== null && value !== undefined && value !== "") {
        // Handle allowed_loan_types as an array
        if (key === "allowed_loan_types") {
          cleanedData[key] = Array.isArray(value) ? value : [value]
        } else {
          cleanedData[key] = value
        }
      }
    }

    // Log any fields that were filtered out
    const filteredOutFields = Object.keys(updateData).filter(
      key => !ALLOWED_ORGANIZATION_COLUMNS.includes(key) && updateData[key] !== null && updateData[key] !== undefined && updateData[key] !== ""
    )
    if (filteredOutFields.length > 0) {
      console.log("[v0] Fields filtered out (not in schema):", filteredOutFields)
    }

    console.log("[v0] Final cleaned data keys:", Object.keys(cleanedData))

    // Only proceed if there's data to update
    if (Object.keys(cleanedData).length === 0) {
      return NextResponse.json({ 
        success: true, 
        message: "No valid fields to update",
        data: null 
      })
    }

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
          error: `Failed to update settings: ${error.message}`,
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
