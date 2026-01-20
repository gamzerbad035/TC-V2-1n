import { createAdminClient } from "@/lib/supabase/admin"
import { type NextRequest, NextResponse } from "next/server"

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { orgId } = body

    if (!orgId) {
      return NextResponse.json({ error: "Organization ID required" }, { status: 400 })
    }

    const supabase = createAdminClient()

    // Get organization details first
    const { data: org, error: fetchError } = await supabase.from("organizations").select("*").eq("id", orgId).single()

    if (fetchError || !org) {
      return NextResponse.json({ error: "Organization not found" }, { status: 404 })
    }

    // Update organization status
    const { data: updateData, error: updateError } = await supabase
      .from("organizations")
      .update({
        status: "approved",
        subscription_status: "pending_payment",
        approved_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", orgId)
      .select()
      .single()

    if (updateError) {
      return NextResponse.json({ error: `Update failed: ${updateError.message}` }, { status: 500 })
    }

    // Log activity with correct column names
    await supabase.from("staff_activity_logs").insert({
      organization_id: orgId,
      action: "cooperative_approved",
      action_category: "approval",
      target_type: "organization",
      target_id: orgId,
      target_name: org.name,
      details: { message: `Cooperative ${org.name} approved and pending payment` },
      is_platform_level: true,
      created_at: new Date().toISOString(),
    })

    return NextResponse.json({ success: true, data: updateData })
  } catch (error) {
    console.error("Approve error:", error)
    return NextResponse.json({ error: error instanceof Error ? error.message : "Failed to approve" }, { status: 500 })
  }
}
