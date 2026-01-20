import { createAdminClient } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const adminClient = await createAdminClient()

    const body = await request.json()
    const { images, organizationId, ...updateData } = body

    console.log("[v0] Updating loan type:", id, updateData)

    const { data, error } = await adminClient
      .from("loan_types")
      .update({
        ...updateData,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select()
      .single()

    if (error) {
      console.error("[v0] Error updating loan type:", error)
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    console.log("[v0] Loan type updated:", data)
    return NextResponse.json({ loanType: data })
  } catch (error: any) {
    console.error("[v0] PUT loan type error:", error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const adminClient = await createAdminClient()

    console.log("[v0] Deleting loan type:", id)

    const { error } = await adminClient.from("loan_types").delete().eq("id", id)

    if (error) {
      console.error("[v0] Error deleting loan type:", error)
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    console.log("[v0] Loan type deleted:", id)
    return NextResponse.json({ success: true })
  } catch (error: any) {
    console.error("[v0] DELETE loan type error:", error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
