import { createClient } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

export async function PATCH(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    console.log("[v0] PATCH status request for program:", params.id)
    const supabase = await createClient()
    const programId = params.id
    const body = await request.json()

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      console.log("[v0] PATCH unauthorized - no user")
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Get the program to verify organization
    const { data: program } = await supabase
      .from("savings_programs")
      .select("organization_id, program_name, is_active, enrollment_open, current_participants")
      .eq("id", programId)
      .single()

    if (!program) {
      console.log("[v0] Program not found:", programId)
      return NextResponse.json({ error: "Program not found" }, { status: 404 })
    }

    console.log("[v0] Program data:", program)

    // Verify user is admin of this organization
    const { data: admin } = await supabase
      .from("organization_admins")
      .select("*")
      .eq("organization_id", program.organization_id)
      .eq("user_id", user.id)
      .single()

    if (!admin) {
      console.log("[v0] User not admin of organization")
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 })
    }

    // Validate the status update request
    const { action } = body
    const validActions = ["close_enrollment", "open_enrollment", "deactivate", "activate"]

    if (!action || !validActions.includes(action)) {
      return NextResponse.json(
        { error: "Invalid action. Must be one of: " + validActions.join(", ") },
        { status: 400 }
      )
    }

    // Business logic validations
    if (action === "deactivate" && program.current_participants > 0) {
      return NextResponse.json(
        { 
          error: "Cannot deactivate program with active participants",
          details: `This program has ${program.current_participants} participant(s). Please close enrollments and wait for all participants to complete before deactivating.`
        },
        { status: 400 }
      )
    }

    // Determine what fields to update based on action
    let updateData: any = {}
    let successMessage = ""

    switch (action) {
      case "close_enrollment":
        updateData = { enrollment_open: false }
        successMessage = "Enrollment closed successfully"
        break
      
      case "open_enrollment":
        if (!program.is_active) {
          return NextResponse.json(
            { error: "Cannot open enrollment for inactive program" },
            { status: 400 }
          )
        }
        updateData = { enrollment_open: true }
        successMessage = "Enrollment opened successfully"
        break
      
      case "deactivate":
        updateData = { is_active: false, enrollment_open: false }
        successMessage = "Program deactivated successfully"
        break
      
      case "activate":
        updateData = { is_active: true }
        successMessage = "Program activated successfully"
        break
    }

    console.log("[v0] Updating program with:", updateData)

    // Update the program
    const { data: updatedProgram, error: updateError } = await supabase
      .from("savings_programs")
      .update({
        ...updateData,
        updated_at: new Date().toISOString(),
      })
      .eq("id", programId)
      .select()
      .single()

    if (updateError) {
      console.error("[v0] Error updating program:", updateError)
      throw updateError
    }

    console.log("[v0] Program updated successfully")

    // TODO: Add audit log entry here
    // await supabase.from("system_activity_logs").insert({
    //   organization_id: program.organization_id,
    //   user_id: user.id,
    //   action: `program_${action}`,
    //   target_type: "savings_program",
    //   target_id: programId,
    //   details: { program_name: program.program_name, action }
    // })

    return NextResponse.json({
      success: true,
      message: successMessage,
      program: updatedProgram,
    })
  } catch (error: any) {
    console.error("[v0] Error updating program status:", error)
    return NextResponse.json(
      {
        error: "Failed to update program status",
        details: error.message || "Unknown error occurred",
      },
      { status: 500 }
    )
  }
}
