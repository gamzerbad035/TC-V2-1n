import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const { organizationId, reason } = await request.json()

    if (!organizationId) {
      return NextResponse.json({ error: "Organization ID required" }, { status: 400 })
    }

    const supabase = createAdminClient()

    const { error } = await supabase
      .from("members")
      .update({
        status: "suspended",
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("organization_id", organizationId)

    if (error) {
      console.error("[Member Suspend] Error:", error)
      return NextResponse.json({ error: "Failed to suspend member" }, { status: 500 })
    }

    // Log activity
    await supabase.from("staff_activity_logs").insert({
      organization_id: organizationId,
      action: "Member Suspended",
      action_category: "member_management",
      target_type: "member",
      target_id: id,
      details: { reason },
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[Member Suspend] Error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
