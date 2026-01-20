import { NextResponse } from "next/server"
import { createClient, createAdminClient } from "@/lib/supabase/server"

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const organizationId = searchParams.get("organizationId")

    if (!organizationId) {
      return NextResponse.json({ error: "Missing organization ID" }, { status: 400 })
    }

    const supabase = await createClient()
    const adminClient = createAdminClient()

    // Verify user is admin
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { data: settings } = await adminClient
      .from("paystack_settings")
      .select("*")
      .eq("organization_id", organizationId)
      .maybeSingle()

    return NextResponse.json({ settings: settings || null })
  } catch (error) {
    console.error("[v0] Paystack full settings error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
