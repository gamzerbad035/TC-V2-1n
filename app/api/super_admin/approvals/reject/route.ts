import { createAdminClient } from "@/lib/supabase/admin"
import { type NextRequest, NextResponse } from "next/server"

export async function POST(request: NextRequest) {
  console.log("[v0] Reject API called")

  try {
    const body = await request.json()
    console.log("[v0] Request body:", body)

    const { orgId, reason } = body

    if (!orgId) {
      console.log("[v0] No orgId provided")
      return NextResponse.json({ error: "Organization ID required" }, { status: 400 })
    }

    if (!reason || !reason.trim()) {
      console.log("[v0] No reason provided")
      return NextResponse.json({ error: "Rejection reason required" }, { status: 400 })
    }

    console.log("[v0] Creating admin client...")
    const supabase = createAdminClient()

    // Get organization details first
    console.log("[v0] Fetching organization:", orgId)
    const { data: org, error: fetchError } = await supabase.from("organizations").select("*").eq("id", orgId).single()

    if (fetchError) {
      console.error("[v0] Error fetching org:", fetchError)
      return NextResponse.json({ error: `Organization fetch failed: ${fetchError.message}` }, { status: 404 })
    }

    if (!org) {
      console.log("[v0] Organization not found")
      return NextResponse.json({ error: "Organization not found" }, { status: 404 })
    }

    console.log("[v0] Found organization:", org.name, "Current status:", org.status)

    // Update organization status
    console.log("[v0] Updating organization status to rejected...")
    const { data: updateData, error: updateError } = await supabase
      .from("organizations")
      .update({
        status: "rejected",
        rejection_reason: reason.trim(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", orgId)
      .select()
      .single()

    if (updateError) {
      console.error("[v0] Error rejecting org:", updateError)
      return NextResponse.json({ error: `Update failed: ${updateError.message}` }, { status: 500 })
    }

    console.log("[v0] Update result:", updateData)

    // Log activity
    const { error: logError } = await supabase.from("staff_activity_logs").insert({
      organization_id: orgId,
      action: "cooperative_rejected",
      action_category: "approval",
      target_type: "organization",
      target_id: orgId,
      target_name: org.name,
      details: { message: `Cooperative ${org.name} rejected`, reason: reason.trim() },
      is_platform_level: true,
      created_at: new Date().toISOString(),
    })

    if (logError) {
      console.log("[v0] Activity log error (non-critical):", logError)
    }

    console.log("[v0] Rejection successful!")
    return NextResponse.json({ success: true, data: updateData })
  } catch (error) {
    console.error("[v0] Reject error:", error)
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Failed to reject",
      },
      { status: 500 },
    )
  }
}
