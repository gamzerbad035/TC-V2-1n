import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"

export async function POST(req: NextRequest, { params }: { params: { programId: string } }) {
  try {
    const supabase = await createClient()
    const { programId } = params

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
      .select("id, organization_id, full_name, email")
      .eq("user_id", user.id)
      .single()

    if (memberError || !member) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 })
    }

    const body = await req.json()
    const { monthly_contribution_amount } = body

    // Get the savings program
    const { data: program, error: programError } = await supabase
      .from("cooperative_savings_programs")
      .select("*")
      .eq("id", programId)
      .eq("organization_id", member.organization_id)
      .single()

    if (programError || !program) {
      return NextResponse.json({ error: "Program not found" }, { status: 404 })
    }

    // Check if program is active
    if (program.status !== "active") {
      return NextResponse.json({ error: "This program is not accepting enrollments" }, { status: 400 })
    }

    // Check enrollment deadline
    if (program.enrollment_deadline) {
      const deadline = new Date(program.enrollment_deadline)
      if (new Date() > deadline) {
        return NextResponse.json({ error: "Enrollment deadline has passed" }, { status: 400 })
      }
    }

    // Check max participants
    if (program.max_participants) {
      const { count } = await supabase
        .from("member_savings_enrollments")
        .select("*", { count: "exact", head: true })
        .eq("program_id", programId)
        .in("status", ["active", "pending"])

      if (count && count >= program.max_participants) {
        return NextResponse.json({ error: "Program has reached maximum participants" }, { status: 400 })
      }
    }

    // Check if already enrolled
    const { data: existingEnrollment } = await supabase
      .from("member_savings_enrollments")
      .select("id, status")
      .eq("program_id", programId)
      .eq("member_id", member.id)
      .maybeSingle()

    if (existingEnrollment) {
      return NextResponse.json({ error: "You are already enrolled in this program" }, { status: 400 })
    }

    // Validate contribution amount
    if (monthly_contribution_amount) {
      const amount = Number(monthly_contribution_amount)
      if (amount < program.min_contribution) {
        return NextResponse.json(
          { error: `Minimum contribution is ${program.min_contribution}` },
          { status: 400 }
        )
      }
      if (program.max_contribution && amount > program.max_contribution) {
        return NextResponse.json(
          { error: `Maximum contribution is ${program.max_contribution}` },
          { status: 400 }
        )
      }
    }

    // Create enrollment
    const { data: enrollment, error: enrollmentError } = await supabase
      .from("member_savings_enrollments")
      .insert({
        program_id: programId,
        member_id: member.id,
        organization_id: member.organization_id,
        monthly_contribution_amount: monthly_contribution_amount || program.min_contribution,
        status: program.requires_approval ? "pending" : "active",
        approval_status: program.requires_approval ? "pending" : "approved",
      })
      .select()
      .single()

    if (enrollmentError) {
      console.error("[v0] Error creating enrollment:", enrollmentError)
      return NextResponse.json({ error: "Failed to enroll in program" }, { status: 500 })
    }

    return NextResponse.json({
      enrollment,
      message: program.requires_approval
        ? "Enrollment request submitted. Awaiting admin approval."
        : "Successfully enrolled in savings program!",
      success: true,
    })
  } catch (error) {
    console.error("[v0] Member enrollment API error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
