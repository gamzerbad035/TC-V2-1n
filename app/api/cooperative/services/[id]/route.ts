import { createAdminClient } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const adminClient = await createAdminClient()

    const body = await request.json()
    const { images, organizationId, ...updateData } = body

    console.log("[v0] Updating service:", id, updateData)

    // Use first image for image_url if provided
    const dataToUpdate = {
      ...updateData,
      image_url: images && images.length > 0 ? images[0] : updateData.image_url,
      updated_at: new Date().toISOString(),
    }

    const { data, error } = await adminClient
      .from("cooperative_services")
      .update(dataToUpdate)
      .eq("id", id)
      .select()
      .single()

    if (error) {
      console.error("[v0] Error updating service:", error)
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    console.log("[v0] Service updated:", data)
    return NextResponse.json({ service: data })
  } catch (error: any) {
    console.error("[v0] PUT service error:", error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const adminClient = await createAdminClient()

    console.log("[v0] Deleting service:", id)

    const { error } = await adminClient.from("cooperative_services").delete().eq("id", id)

    if (error) {
      console.error("[v0] Error deleting service:", error)
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    console.log("[v0] Service deleted:", id)
    return NextResponse.json({ success: true })
  } catch (error: any) {
    console.error("[v0] DELETE service error:", error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
