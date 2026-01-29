import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const body = await request.json()
    console.log("[v0] Member update request for ID:", id)
    console.log("[v0] Update body received:", { ...body, organizationId: body.organizationId })
    
    const { organizationId, ...updateData } = body

    if (!organizationId) {
      console.log("[v0] Missing organization ID")
      return NextResponse.json({ error: "Organization ID required" }, { status: 400 })
    }

    const supabase = await createAdminClient()

    // Update member
    const { data, error } = await supabase
      .from("members")
      .update({
        ...updateData,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("organization_id", organizationId)
      .select()
      .single()

    if (error) {
      console.error("[v0] Database error updating member:", error)
      return NextResponse.json({ error: `Failed to update member: ${error.message}` }, { status: 500 })
    }

    console.log("[v0] Member updated successfully")
    return NextResponse.json({ success: true, member: data })
  } catch (error: any) {
    console.error("[v0] Member update exception:", error)
    return NextResponse.json({ error: `Internal server error: ${error.message}` }, { status: 500 })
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
