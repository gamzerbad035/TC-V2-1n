import { createAdminClient } from "@/lib/supabase/server"
import { getMemberSession } from "@/lib/member-auth"
import { NextResponse } from "next/server"

export const dynamic = "force-dynamic"

// PATCH - Update enrollment (pause, resume, cancel)
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id: enrollmentId } = await params
    const session = await getMemberSession()

    if (!session || !session.memberId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await request.json()
    const { action } = body

    if (!action || !["pause", "resume", "cancel"].includes(action)) {
      return NextResponse.json({ error: "Invalid action" }, { status: 400 })
    }

    const supabase = createAdminClient()

    // Get enrollment
    const { data: enrollment } = await supabase
      .from("savings_program_enrollments")
      .select("*")
      .eq("id", enrollmentId)
      .eq("member_id", session.memberId)
      .single()

    if (!enrollment) {
      return NextResponse.json({ error: "Enrollment not found" }, { status: 404 })
    }

    const newStatus = action === "pause" ? "paused" : action === "resume" ? "active" : "cancelled"

    const { data: updated, error } = await supabase
      .from("savings_program_enrollments")
      .update({ status: newStatus })
      .eq("id", enrollmentId)
      .select()
      .single()

    if (error) {
      console.error("Update enrollment error:", error)
      return NextResponse.json({ error: "Failed to update enrollment" }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      enrollment: updated,
      message: `Enrollment ${action}ed successfully`,
    })
  } catch (error) {
    console.error("Error in enrollment PATCH:", error)
    return NextResponse.json({ error: "Failed to update enrollment" }, { status: 500 })
  }
}

// DELETE - Cancel enrollment
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id: enrollmentId } = await params
    const session = await getMemberSession()

    if (!session || !session.memberId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const supabase = createAdminClient()

    // Get enrollment
    const { data: enrollment } = await supabase
      .from("savings_program_enrollments")
      .select("*")
      .eq("id", enrollmentId)
      .eq("member_id", session.memberId)
      .single()

    if (!enrollment) {
      return NextResponse.json({ error: "Enrollment not found" }, { status: 404 })
    }

    // Update status to cancelled instead of deleting
    const { error } = await supabase
      .from("savings_program_enrollments")
      .update({ status: "cancelled" })
      .eq("id", enrollmentId)

    if (error) {
      console.error("Delete enrollment error:", error)
      return NextResponse.json({ error: "Failed to cancel enrollment" }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      message: "Enrollment cancelled successfully",
    })
  } catch (error) {
    console.error("Error in enrollment DELETE:", error)
    return NextResponse.json({ error: "Failed to cancel enrollment" }, { status: 500 })
  }
}
