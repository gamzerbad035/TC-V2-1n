import { createClient } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id: programId } = await params
    const supabase = await createClient()
    const body = await request.json()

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

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id: programId } = await params
    const supabase = await createClient()

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Get the program to verify organization
    const { data: program } = await supabase
      .from("savings_programs")
      .select("organization_id, current_participants")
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

    // Check if program has active enrollments
    const { data: enrollments, error: enrollmentError } = await supabase
      .from("member_program_enrollments")
      .select("id")
      .eq("program_id", programId)
      .eq("enrollment_status", "active")

    if (enrollmentError) {
      console.error("Error checking enrollments:", enrollmentError)
    }

    if (enrollments && enrollments.length > 0) {
      return NextResponse.json({ 
        error: "Cannot delete program with active enrollments", 
        details: `This program has ${enrollments.length} active enrollment(s). Please close enrollments first.`
      }, { status: 400 })
    }

    // Delete related data in order
    await supabase.from("savings_contributions").delete().eq("program_id", programId)
    await supabase.from("member_program_enrollments").delete().eq("program_id", programId)
    await supabase.from("savings_program_transactions").delete().eq("program_id", programId)
    await supabase.from("savings_interest_calculations").delete().eq("program_id", programId)
    await supabase.from("savings_withdrawal_requests").delete().eq("program_id", programId)

    // Delete the program
    const { error: deleteError } = await supabase
      .from("savings_programs")
      .delete()
      .eq("id", programId)

    if (deleteError) {
      console.error("Error deleting program:", deleteError)
      throw deleteError
    }

    return NextResponse.json({ success: true, message: "Program deleted successfully" })
  } catch (error: any) {
    console.error("Error deleting savings program:", error)
    return NextResponse.json({ 
      error: "Failed to delete savings program", 
      details: error.message || "Unknown error occurred"
    }, { status: 500 })
  }
}
