import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"

export async function GET(req: NextRequest) {
  try {
    const supabase = await createClient()

    // Get authenticated user
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Get member
    const { data: member, error: memberError } = await supabase
      .from("members")
      .select("id, organization_id")
      .eq("user_id", user.id)
      .single()

    if (memberError || !member) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 })
    }

    // Get all active savings programs for this organization
    const { data: programs, error: programsError } = await supabase
      .from("cooperative_savings_programs")
      .select("*")
      .eq("organization_id", member.organization_id)
      .eq("status", "active")
      .order("created_at", { ascending: false })

    if (programsError) {
      console.error("[v0] Error fetching programs:", programsError)
      return NextResponse.json({ error: "Failed to fetch programs" }, { status: 500 })
    }

    // Get member's enrollments
    const { data: enrollments, error: enrollmentsError } = await supabase
      .from("member_savings_enrollments")
      .select("*")
      .eq("member_id", member.id)

    if (enrollmentsError) {
      console.error("[v0] Error fetching enrollments:", enrollmentsError)
    }

    // Mark which programs the member is enrolled in
    const programsWithEnrollment = programs?.map((program) => {
      const enrollment = enrollments?.find((e) => e.program_id === program.id)
      return {
        ...program,
        is_enrolled: !!enrollment,
        enrollment_status: enrollment?.status,
        enrollment_approval_status: enrollment?.approval_status,
        enrollment_id: enrollment?.id,
        current_balance: enrollment?.current_balance || 0,
      }
    })

    return NextResponse.json({
      programs: programsWithEnrollment || [],
      success: true,
    })
  } catch (error) {
    console.error("[v0] Member savings programs API error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
