import { type NextRequest, NextResponse } from "next/server"
import { createClient, createAdminClient } from "@/lib/supabase/server"

export async function GET(request: NextRequest) {
  const supabase = await createClient()
  const { searchParams } = new URL(request.url)
  const organizationId = searchParams.get("organizationId")

  if (!organizationId) {
    return NextResponse.json({ error: "Organization ID required" }, { status: 400 })
  }

  // Verify user is admin of this organization
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { data: orgAdmin } = await supabase
    .from("organization_admins")
    .select("organization_id")
    .eq("user_id", user.id)
    .eq("organization_id", organizationId)
    .single()

  if (!orgAdmin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  // Fetch Paystack settings
  const { data: settings, error } = await supabase
    .from("paystack_settings")
    .select("*")
    .eq("organization_id", organizationId)
    .single()

  if (error && error.code !== "PGRST116") {
    return NextResponse.json({ error: "Failed to fetch settings" }, { status: 500 })
  }

  return NextResponse.json({ settings })
}

export async function POST(request: NextRequest) {
  const supabase = await createClient()
  const adminClient = createAdminClient()
  const body = await request.json()

  const { organizationId, public_key, secret_key, is_enabled } = body

  if (!organizationId) {
    return NextResponse.json({ error: "Organization ID required" }, { status: 400 })
  }

  // Verify user is admin of this organization
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { data: orgAdmin } = await supabase
    .from("organization_admins")
    .select("organization_id")
    .eq("user_id", user.id)
    .eq("organization_id", organizationId)
    .single()

  if (!orgAdmin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  // Check if settings exist
  const { data: existingSettings } = await adminClient
    .from("paystack_settings")
    .select("id")
    .eq("organization_id", organizationId)
    .single()

  let result
  if (existingSettings) {
    // Update existing settings
    result = await adminClient
      .from("paystack_settings")
      .update({
        public_key,
        secret_key,
        is_enabled,
        updated_at: new Date().toISOString(),
      })
      .eq("organization_id", organizationId)
  } else {
    // Insert new settings
    result = await adminClient.from("paystack_settings").insert({
      organization_id: organizationId,
      public_key,
      secret_key,
      is_enabled,
    })
  }

  if (result.error) {
    console.error("Failed to save Paystack settings:", result.error)
    return NextResponse.json({ error: "Failed to save settings" }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}
