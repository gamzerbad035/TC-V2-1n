import { createAdminClient } from "@/lib/supabase/server"
import { getMemberSession } from "@/lib/member-auth"
import { NextResponse } from "next/server"

export const dynamic = "force-dynamic"

// GET - Fetch member's cooperative savings programs and their enrollments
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

    // Fetch all savings programs for the cooperative — is_active not status column
    const { data: programs, error: programsError } = await supabase
      .from("savings_programs")
      .select("*")
      .eq("organization_id", member.organization_id)
      .eq("is_active", true)
      .order("created_at", { ascending: false })

    if (programsError) {
      console.error("Error fetching programs:", programsError)
      return NextResponse.json({ error: "Failed to fetch programs" }, { status: 500 })
    }

    // Fetch member's enrollments
    const { data: enrollments } = await supabase
      .from("savings_program_enrollments")
      .select("*")
      .eq("member_id", session.memberId)
      .eq("organization_id", member.organization_id)

    // Map enrollments by program ID for easy lookup
    const enrollmentMap: Record<string, any> = {}
    enrollments?.forEach((e) => {
      enrollmentMap[e.savings_program_id] = e
    })

    // Enrich programs with enrollment data
    const enrichedPrograms = (programs || []).map((program) => ({
      ...program,
      enrollment: enrollmentMap[program.id] || null,
      isEnrolled: !!enrollmentMap[program.id],
    }))

    return NextResponse.json({
      programs: enrichedPrograms,
      enrollmentCount: enrollments?.length || 0,
    })
  } catch (error) {
    console.error("Error in savings programs GET:", error)
    return NextResponse.json({ error: "Failed to fetch programs" }, { status: 500 })
  }
}

// POST - Enroll member in a savings program
export async function POST(request: Request) {
  try {
    const session = await getMemberSession()

    if (!session || !session.memberId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await request.json()
    const { programId, contributionAmount, contributionFrequency, customDates } = body

    if (!programId || !contributionAmount || !contributionFrequency) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 })
    }

    if (contributionAmount <= 0) {
      return NextResponse.json({ error: "Contribution amount must be greater than 0" }, { status: 400 })
    }

    const supabase = createAdminClient()

    // Get member
    const { data: member } = await supabase
      .from("members")
      .select("id, organization_id")
      .eq("id", session.memberId)
      .single()

    if (!member) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 })
    }

    // Verify program exists and belongs to the member's cooperative
    const { data: program } = await supabase
      .from("savings_programs")
      .select("*")
      .eq("id", programId)
      .eq("organization_id", member.organization_id)
      .single()

    if (!program) {
      return NextResponse.json({ error: "Savings program not found" }, { status: 404 })
    }

    // Check if already enrolled
    const { data: existingEnrollment } = await supabase
      .from("savings_program_enrollments")
      .select("id")
      .eq("member_id", member.id)
      .eq("savings_program_id", programId)
      .maybeSingle()

    if (existingEnrollment) {
      return NextResponse.json({ error: "Already enrolled in this program" }, { status: 400 })
    }

    // Calculate next contribution date based on frequency
    let nextDate = new Date()
    if (contributionFrequency === "weekly") {
      nextDate.setDate(nextDate.getDate() + 7)
    } else if (contributionFrequency === "biweekly") {
      nextDate.setDate(nextDate.getDate() + 14)
    } else if (contributionFrequency === "monthly") {
      nextDate.setMonth(nextDate.getMonth() + 1)
    } else if (contributionFrequency === "quarterly") {
      nextDate.setMonth(nextDate.getMonth() + 3)
    } else if (contributionFrequency === "annually") {
      nextDate.setFullYear(nextDate.getFullYear() + 1)
    } else if (contributionFrequency === "custom" && customDates) {
      // For custom, use the first custom date in the current/next month
      const dates = JSON.parse(customDates)
      const currentDay = new Date().getDate()
      const firstFutureDate = dates.find((d: number) => d > currentDay)
      if (firstFutureDate) {
        nextDate.setDate(firstFutureDate)
      } else {
        nextDate.setMonth(nextDate.getMonth() + 1)
        nextDate.setDate(dates[0] || 1)
      }
    }

    // Create enrollment
    const { data: enrollment, error: enrollmentError } = await supabase
      .from("savings_program_enrollments")
      .insert({
        organization_id: member.organization_id,
        savings_program_id: programId,
        member_id: member.id,
        contribution_amount: contributionAmount,
        contribution_frequency: contributionFrequency,
        custom_dates: contributionFrequency === "custom" ? customDates : null,
        next_contribution_date: nextDate.toISOString().split("T")[0],
        status: "active",
      })
      .select()
      .single()

    if (enrollmentError) {
      console.error("Enrollment creation error:", enrollmentError)
      return NextResponse.json({ error: "Failed to create enrollment" }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      enrollment,
      message: `Successfully enrolled in ${program.program_name}. First contribution scheduled for ${nextDate.toLocaleDateString()}`,
    })
  } catch (error) {
    console.error("Error in savings programs POST:", error)
    return NextResponse.json({ error: "Failed to enroll in program" }, { status: 500 })
  }
}
