import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id: memberId } = await params
    const { organizationId, reason } = await request.json()

    if (!memberId || !organizationId) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 })
    }

    const supabase = createAdminClient()

    // Update member status to rejected
    const { error: updateError } = await supabase
      .from("members")
      .update({
        status: "rejected",
      })
      .eq("id", memberId)
      .eq("organization_id", organizationId)

    if (updateError) {
      console.error("[v0] Error rejecting member:", updateError)
      return NextResponse.json({ error: "Failed to reject member" }, { status: 500 })
    }

    // Log the rejection
    await supabase.from("staff_activity_logs").insert({
      organization_id: organizationId,
      action: "member_rejected",
      action_category: "members",
      target_type: "member",
      target_id: memberId,
      details: { reason: reason || "No reason provided" },
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[v0] Rejection error:", error)
    return NextResponse.json({ error: "Failed to reject member" }, { status: 500 })
  }
}
