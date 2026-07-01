import { createClient } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

// GET - Fetch all members enrolled in a program
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: programId } = await params
    const supabase = await createClient()

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Get program and verify admin access
    const { data: program } = await supabase
      .from("savings_programs")
      .select("organization_id, program_name")
      .eq("id", programId)
      .single()

    if (!program) {
      return NextResponse.json({ error: "Program not found" }, { status: 404 })
    }

    // Verify admin
    const { data: admin } = await supabase
      .from("organization_admins")
      .select("*")
      .eq("organization_id", program.organization_id)
      .eq("user_id", user.id)
      .single()

    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 })
    }

    // Fetch enrolled members — use member_id column (not member_number)
    const { data: members, error } = await supabase
      .from("member_program_enrollments")
      .select(`
        id,
        enrollment_date,
        enrollment_status,
        enrolled_amount,
        target_amount,
        total_contributed,
        last_contribution_date,
        contribution_count,
        enrollment_notes,
        members:member_id (
          id,
          member_id,
          full_name,
          email,
          phone,
          status
        )
      `)
      .eq("program_id", programId)
      .order("enrollment_date", { ascending: false })

    if (error) throw error

    // Calculate statistics
    const totalMembers = members?.length || 0
    const activeMembers = members?.filter((m) => m.enrollment_status === "active").length || 0
    const totalContributed = members?.reduce((sum, m) => sum + Number(m.total_contributed || 0), 0) || 0
    const avgContribution = totalMembers > 0 ? totalContributed / totalMembers : 0

    return NextResponse.json({
      program: {
        id: programId,
        name: program.program_name,
      },
      members: members || [],
      statistics: {
        totalMembers,
        activeMembers,
        inactiveMembers: totalMembers - activeMembers,
        totalContributed,
        avgContribution,
      },
    })
  } catch (error) {
    console.error("Error fetching program members:", error)
    return NextResponse.json(
      { error: "Failed to fetch program members" },
      { status: 500 }
    )
  }
}

// POST - Manually add a member to a program (admin function)
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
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

    // Get program and verify admin access
    const { data: program } = await supabase
      .from("savings_programs")
      .select("organization_id, max_participants, current_participants")
      .eq("id", programId)
      .single()

    if (!program) {
      return NextResponse.json({ error: "Program not found" }, { status: 404 })
    }

    // Verify admin
    const { data: admin } = await supabase
      .from("organization_admins")
      .select("*")
      .eq("organization_id", program.organization_id)
      .eq("user_id", user.id)
      .single()

    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 })
    }

    // Validate member exists
    const { data: member } = await supabase
      .from("members")
      .select("id")
      .eq("id", body.member_id)
      .eq("organization_id", program.organization_id)
      .single()

    if (!member) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 })
    }

    // Check if member is already enrolled
    const { data: existing } = await supabase
      .from("member_program_enrollments")
      .select("id")
      .eq("program_id", programId)
      .eq("member_id", body.member_id)
      .single()

    if (existing) {
      return NextResponse.json(
        { error: "Member is already enrolled in this program" },
        { status: 400 }
      )
    }

    // Create enrollment
    const { data: enrollment, error } = await supabase
      .from("member_program_enrollments")
      .insert({
        program_id: programId,
        member_id: body.member_id,
        organization_id: program.organization_id,
        enrolled_amount: body.enrolled_amount || 0,
        target_amount: body.target_amount || null,
        enrollment_status: body.enrollment_status || "active",
        enrollment_date: new Date().toISOString(),
        enrollment_notes: body.notes || null,
      })
      .select()
      .single()

    if (error) throw error

    return NextResponse.json(enrollment)
  } catch (error) {
    console.error("Error adding member to program:", error)
    return NextResponse.json(
      { error: "Failed to add member to program" },
      { status: 500 }
    )
  }
}
