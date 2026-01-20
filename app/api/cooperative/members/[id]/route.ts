import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const body = await request.json()
    const { organizationId, ...updateData } = body

    if (!organizationId) {
      return NextResponse.json({ error: "Organization ID required" }, { status: 400 })
    }

    const supabase = createAdminClient()

    // Update member
    const { error } = await supabase
      .from("members")
      .update({
        ...updateData,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("organization_id", organizationId)

    if (error) {
      console.error("[Member Update] Error:", error)
      return NextResponse.json({ error: "Failed to update member" }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[Member Update] Error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const { organizationId } = await request.json()

    if (!organizationId) {
      return NextResponse.json({ error: "Organization ID required" }, { status: 400 })
    }

    const supabase = createAdminClient()

    // Delete member's related data first
    await supabase.from("member_wallets").delete().eq("member_id", id)
    await supabase.from("member_pins").delete().eq("member_id", id)

    // Delete member
    const { error } = await supabase.from("members").delete().eq("id", id).eq("organization_id", organizationId)

    if (error) {
      console.error("[Member Delete] Error:", error)
      return NextResponse.json({ error: "Failed to delete member" }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[Member Delete] Error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
