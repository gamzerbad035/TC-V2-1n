import { NextResponse } from "next/server"
import { createClient, createAdminClient } from "@/lib/supabase/server"

export async function POST(request: Request) {
  try {
    const { organizationId, publicKey, secretKey, webhookSecret, isEnabled } = await request.json()

    console.log("[v0] Paystack settings POST request for org:", organizationId)

    if (!organizationId || !publicKey || !secretKey) {
      console.error("[v0] Missing required fields:", {
        organizationId: !!organizationId,
        publicKey: !!publicKey,
        secretKey: !!secretKey,
      })
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 })
    }

    const supabase = await createClient()
    const adminClient = createAdminClient()

    // Verify user is admin of this organization
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      console.error("[v0] No authenticated user")
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    console.log("[v0] Checking authorization for user:", user.id)

    const { data: orgAdmin } = await supabase
      .from("organization_admins")
      .select("id")
      .eq("user_id", user.id)
      .eq("organization_id", organizationId)
      .maybeSingle()

    if (!orgAdmin) {
      const { data: coopUser } = await supabase
        .from("cooperative_users")
        .select("id")
        .eq("user_id", user.id)
        .eq("organization_id", organizationId)
        .in("role", ["admin", "cooperative_admin"])
        .maybeSingle()

      if (!coopUser) {
        console.error("[v0] User not authorized for this organization")
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
      }
      console.log("[v0] User authorized via cooperative_users")
    } else {
      console.log("[v0] User authorized via organization_admins")
    }

    // Check if settings exist
    const { data: existingSettings } = await adminClient
      .from("paystack_settings")
      .select("id")
      .eq("organization_id", organizationId)
      .maybeSingle()

    if (existingSettings) {
      console.log("[v0] Updating existing Paystack settings")
      const { error: updateError } = await adminClient
        .from("paystack_settings")
        .update({
          public_key: publicKey,
          secret_key: secretKey,
          webhook_secret: webhookSecret || null,
          is_enabled: isEnabled ?? true,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existingSettings.id)

      if (updateError) {
        console.error("[v0] Failed to update Paystack settings:", updateError)
        return NextResponse.json({ error: "Failed to update settings" }, { status: 500 })
      }
      console.log("[v0] Paystack settings updated successfully")
    } else {
      console.log("[v0] Creating new Paystack settings")
      const { error: insertError } = await adminClient.from("paystack_settings").insert({
        organization_id: organizationId,
        public_key: publicKey,
        secret_key: secretKey,
        webhook_secret: webhookSecret || null,
        is_enabled: isEnabled ?? true,
      })

      if (insertError) {
        console.error("[v0] Failed to create Paystack settings:", insertError)
        return NextResponse.json({ error: "Failed to create settings" }, { status: 500 })
      }
      console.log("[v0] Paystack settings created successfully")
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[v0] Paystack settings error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const organizationId = searchParams.get("organizationId")

    console.log("[v0] Paystack settings GET request for org:", organizationId)

    if (!organizationId) {
      return NextResponse.json({ error: "Missing organization ID" }, { status: 400 })
    }

    const adminClient = createAdminClient()

    const { data: settings, error } = await adminClient
      .from("paystack_settings")
      .select("public_key, is_enabled")
      .eq("organization_id", organizationId)
      .eq("is_enabled", true)
      .maybeSingle()

    if (error) {
      console.error("[v0] Paystack settings fetch error:", error)
      return NextResponse.json({ error: "Failed to fetch settings" }, { status: 500 })
    }

    // If no org-specific settings, try global key
    if (!settings?.public_key) {
      console.log("[v0] No cooperative-specific Paystack key, using global fallback")
      const globalKey = process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY
      if (globalKey) {
        return NextResponse.json({ publicKey: globalKey, isGlobal: true })
      }
      console.warn("[v0] No Paystack key available (neither cooperative nor global)")
      return NextResponse.json({ publicKey: null })
    }

    console.log("[v0] Using cooperative-specific Paystack key")
    return NextResponse.json({ publicKey: settings.public_key, isGlobal: false })
  } catch (error) {
    console.error("[v0] Paystack GET error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
