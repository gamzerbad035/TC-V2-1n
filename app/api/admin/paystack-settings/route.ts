import { NextResponse, type NextRequest } from "next/server"
import { createClient, createAdminClient } from "@/lib/supabase/server"

export async function GET() {
  try {
    const supabase = await createClient()

    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 })
    }

    // Verify super admin
    const { data: superAdmin } = await supabase.from("super_admins").select("*").eq("user_id", user.id).single()

    if (!superAdmin) {
      return NextResponse.json({ error: "Not authorized" }, { status: 403 })
    }

    // Get global paystack settings (organization_id is null for global settings)
    const adminClient = createAdminClient()
    const { data: paystackSettings } = await adminClient
      .from("paystack_settings")
      .select("*")
      .is("organization_id", null)
      .maybeSingle()

    return NextResponse.json({ paystackSettings })
  } catch (error) {
    console.error("Error fetching Paystack settings:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()

    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 })
    }

    // Verify super admin
    const { data: superAdmin } = await supabase.from("super_admins").select("*").eq("user_id", user.id).single()

    if (!superAdmin) {
      return NextResponse.json({ error: "Not authorized" }, { status: 403 })
    }

    const body = await request.json()
    const { public_key, secret_key, is_enabled } = body

    const adminClient = createAdminClient()

    // Check if global settings exist
    const { data: existingSettings } = await adminClient
      .from("paystack_settings")
      .select("id")
      .is("organization_id", null)
      .maybeSingle()

    if (existingSettings) {
      // Update existing settings
      const { error } = await adminClient
        .from("paystack_settings")
        .update({
          public_key,
          secret_key,
          is_enabled,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existingSettings.id)

      if (error) throw error
    } else {
      // Insert new global settings (organization_id is null)
      const { error } = await adminClient.from("paystack_settings").insert({
        organization_id: null,
        public_key,
        secret_key,
        is_enabled,
      })

      if (error) throw error
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error saving Paystack settings:", error)
    return NextResponse.json({ error: "Failed to save settings" }, { status: 500 })
  }
}
