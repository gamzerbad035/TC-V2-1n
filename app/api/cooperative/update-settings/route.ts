import { cooperativeActor, recordAdminEvent } from "@/lib/console/server";
import { type NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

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
];

export async function POST(req: NextRequest) {
  try {
    const actor = await cooperativeActor();
    if (!actor)
      return NextResponse.json(
        { error: "Active cooperative administrator required" },
        { status: 403 },
      );
    const supabase = createAdminClient();
    const body = await req.json();

    const { organizationId: submittedOrganizationId, ...updateData } = body;
    if (
      submittedOrganizationId &&
      submittedOrganizationId !== actor.organizationId
    )
      return NextResponse.json(
        { error: "Organization mismatch" },
        { status: 403 },
      );
    const organizationId = actor.organizationId;

    if (!organizationId) {
      return NextResponse.json(
        { error: "Organization ID is required" },
        { status: 400 },
      );
    }

    // Filter data to only include allowed fields and non-empty values
    const cleanedData: Record<string, any> = {};
    for (const [key, value] of Object.entries(updateData)) {
      // Only include allowed fields
      if (!ALLOWED_ORGANIZATION_FIELDS.includes(key)) {
        continue;
      }

      // Allow optional profile fields to be cleared; name and country remain required.
      if (value === "" || value === null) {
        if (key === "name" || key === "office_country")
          return NextResponse.json(
            { error: `${key} cannot be empty` },
            { status: 400 },
          );
        cleanedData[key] = key === "allowed_loan_types" ? [] : null;
        continue;
      }
      if (typeof value === "string" && value.length > 5000)
        return NextResponse.json(
          { error: `${key} is too long` },
          { status: 400 },
        );
      if (
        ["official_email", "notification_email"].includes(key) &&
        (typeof value !== "string" || !/^\S+@\S+\.\S+$/.test(value))
      )
        return NextResponse.json(
          { error: "Enter a valid email address" },
          { status: 400 },
        );
      if (
        [
          "year_established",
          "min_savings_requirement",
          "late_payment_penalty_rate",
        ].includes(key)
      ) {
        const numeric = Number(value);
        if (!Number.isFinite(numeric) || numeric < 0)
          return NextResponse.json(
            { error: `Invalid ${key}` },
            { status: 400 },
          );
        cleanedData[key] = numeric;
        continue;
      }
      if (
        ["email_alerts_enabled", "sms_alerts_enabled"].includes(key) &&
        typeof value !== "boolean"
      )
        return NextResponse.json(
          { error: "Invalid notification preference" },
          { status: 400 },
        );
      // Skip undefined values (but keep false and 0)
      if (value === null || value === undefined || value === "") {
        continue;
      }

      // Handle allowed_loan_types as an array
      if (key === "allowed_loan_types") {
        cleanedData[key] = Array.isArray(value) ? value : [value];
      } else {
        cleanedData[key] = value;
      }
    }

    // If no valid fields to update, return early
    if (Object.keys(cleanedData).length === 0) {
      return NextResponse.json(
        { error: "No valid fields to update" },
        { status: 400 },
      );
    }

    const { data, error } = await supabase
      .from("organizations")
      .update({
        ...cleanedData,
        updated_at: new Date().toISOString(),
      })
      .eq("id", organizationId)
      .select()
      .single();

    if (error) {
      console.error("[v0] Update error:", error);
      return NextResponse.json(
        {
          error: `Failed to update settings: ${error.message}`,
          code: error.code,
        },
        { status: 500 },
      );
    }

    await recordAdminEvent(
      req,
      actor,
      "cooperative.settings_updated",
      "success",
      { fields: Object.keys(cleanedData) },
    );
    return NextResponse.json({ success: true, data });
  } catch (error: any) {
    console.error("[v0] Settings update error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
