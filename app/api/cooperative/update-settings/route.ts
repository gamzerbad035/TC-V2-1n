import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"

// Define the allowed fields that can be updated in organizations table
const ALLOWED_ORGANIZATION_FIELDS = [
  // Organization Profile
  "name",
  "organization_type",
  "year_established",
  "primary_sector",
  "registration_type",
  "registration_number",
  "issuing_authority",
  "date_of_registration",
  "official_phone",
  "official_email",
  "office_street",
  "office_city",
  "office_lga",
  "office_state",
  "office_country",
  // Contact & Communication
  "primary_contact_person",
  "secondary_contact_person",
  "notification_email",
  "notification_phone",
  "email_alerts_enabled",
  "sms_alerts_enabled",
  // Policy & Rules
  "min_savings_requirement",
  "loan_eligibility_criteria",
  "default_repayment_terms",
  "late_payment_penalty_rate",
  "approval_workflow",
  // Workflow Settings
  "member_onboarding_rules",
  "contribution_validation_rules",
  "loan_disbursement_logic",
  "allowed_loan_types",
  // Manual Payment Account
  "manual_account_name",
  "manual_account_number",
  "manual_bank_name",
  "manual_bank_code",
]

export async function POST(req: NextRequest) {
  try {
    const supabase = createAdminClient()
    const body = await req.json()

    const { organizationId, ...updateData } = body

    if (!organizationId) {
      return NextResponse.json(
        { error: "Organization ID is required" },
        { status: 400 }
      )
    }

    // Filter data to only include allowed fields and non-empty values
    const cleanedData: Record<string, any> = {}
    for (const [key, value] of Object.entries(updateData)) {
      // Only include allowed fields
      if (!ALLOWED_ORGANIZATION_FIELDS.includes(key)) {
        continue
      }
      
      // Skip null, undefined, and empty strings (but keep false and 0)
      if (value === null || value === undefined || value === "") {
        continue
      }
      
      // Handle allowed_loan_types as an array
      if (key === "allowed_loan_types") {
        cleanedData[key] = Array.isArray(value) ? value : [value]
      } else {
        cleanedData[key] = value
      }
    }

    // If no valid fields to update, return early
    if (Object.keys(cleanedData).length === 0) {
      return NextResponse.json(
        { error: "No valid fields to update" },
        { status: 400 }
      )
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
        }, 
        { status: 500 }
      )
    }

    return NextResponse.json({ success: true, data })
  } catch (error: any) {
    console.error("[v0] Settings update error:", error)
    return NextResponse.json({ error: error.message }, { status: 500 }
  )
  }
}
