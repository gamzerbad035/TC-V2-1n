import { createAdminClient } from "@/lib/supabase/server"
import { getMemberSession } from "@/lib/member-auth"
import { NextResponse } from "next/server"

export async function GET() {
  try {
    console.log("[v0] Available programs API called")
    const session = await getMemberSession()

    if (!session || !session.memberId) {
      console.log("[v0] Unauthorized - no session")
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    console.log("[v0] Member ID:", session.memberId)
    const supabase = createAdminClient()

    // Get member's organization
    const { data: member } = await supabase
      .from("members")
      .select("organization_id")
      .eq("id", session.memberId)
      .single()

    if (!member) {
      console.log("[v0] Member not found")
      return NextResponse.json({ error: "Member not found" }, { status: 404 })
    }

    console.log("[v0] Organization ID:", member.organization_id)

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
      console.error("[v0] Error fetching programs:", error)
      throw error
    }

    console.log("[v0] Found", programs?.length || 0, "programs")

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

    console.log("[v0] Returning", enhancedPrograms?.length || 0, "enhanced programs")
    console.log("[v0] First program sample:", enhancedPrograms?.[0]?.program_name)
    return NextResponse.json(enhancedPrograms || [])
  } catch (error) {
    console.error("[v0] Error fetching available programs:", error)
    return NextResponse.json({ error: "Failed to fetch programs", details: error instanceof Error ? error.message : "Unknown error" }, { status: 500 })
  }
}
