import { createAdminClient } from "@/lib/supabase/server"
import { getMemberSession } from "@/lib/member-auth"
import { NextResponse } from "next/server"

export async function GET() {
  try {
    const session = await getMemberSession()

    if (!session || !session.memberId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const supabase = createAdminClient()

    // Get member's organization
    const { data: member } = await supabase
      .from("members")
      .select("organization_id")
      .eq("id", session.memberId)
      .single()

    if (!member) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 })
    }

    // Fetch all active savings programs for the organization
    const { data: programs, error } = await supabase
      .from("savings_programs")
      .select(`
        *,
        member_program_enrollments!left (
          id,
          member_id,
          enrollment_status
        )
      `)
      .eq("organization_id", member.organization_id)
      .eq("status", "active")
      .order("created_at", { ascending: false })

    if (error) {
      console.error("Error fetching programs:", error)
      throw error
    }

    // Filter and enhance programs with enrollment status
    const enhancedPrograms = programs?.map((program: any) => {
      const memberEnrollment = program.member_program_enrollments?.find(
        (e: any) => e.member_id === session.memberId && e.enrollment_status === "active"
      )

      const isEnrolled = !!memberEnrollment
      const isFull = program.max_participants && program.current_participants >= program.max_participants
      const canJoin = !isEnrolled && !isFull

      return {
        ...program,
        isEnrolled,
        isFull,
        canJoin,
        spotsRemaining: program.max_participants ? program.max_participants - (program.current_participants || 0) : null,
      }
    })

    return NextResponse.json(enhancedPrograms || [])
  } catch (error) {
    console.error("Error fetching available programs:", error)
    return NextResponse.json({ error: "Failed to fetch programs" }, { status: 500 })
  }
}
