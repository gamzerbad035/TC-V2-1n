import { createClient } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

export async function PUT(request: Request, { params }: { params: { id: string } }) {
  try {
    const supabase = await createClient()
    const body = await request.json()
    const programId = params.id

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Get the program to verify organization
    const { data: program } = await supabase
      .from("savings_programs")
      .select("organization_id")
      .eq("id", programId)
      .single()

    if (!program) {
      return NextResponse.json({ error: "Program not found" }, { status: 404 })
    }

    // Verify user is admin of this organization
    const { data: admin } = await supabase
      .from("organization_admins")
      .select("*")
      .eq("organization_id", program.organization_id)
      .eq("user_id", user.id)
      .single()

    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 })
    }

    // Update the program
    const { data: updatedProgram, error } = await supabase
      .from("savings_programs")
      .update(body)
      .eq("id", programId)
      .select()
      .single()

    if (error) throw error

    return NextResponse.json(updatedProgram)
  } catch (error) {
    console.error("Error updating savings program:", error)
    return NextResponse.json({ error: "Failed to update savings program" }, { status: 500 })
  }
}

export async function DELETE(request: Request, { params }: { params: { id: string } }) {
  try {
    const supabase = await createClient()
    const programId = params.id

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Get the program to verify organization
    const { data: program } = await supabase
      .from("savings_programs")
      .select("organization_id")
      .eq("id", programId)
      .single()

    if (!program) {
      return NextResponse.json({ error: "Program not found" }, { status: 404 })
    }

    // Verify user is admin of this organization
    const { data: admin } = await supabase
      .from("organization_admins")
      .select("*")
      .eq("organization_id", program.organization_id)
      .eq("user_id", user.id)
      .single()

    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 })
    }

    // Delete the program
    const { error } = await supabase.from("savings_programs").delete().eq("id", programId)

    if (error) throw error

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error deleting savings program:", error)
    return NextResponse.json({ error: "Failed to delete savings program" }, { status: 500 })
  }
}
