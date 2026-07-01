import { createClient, createAdminClient } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

export const dynamic = "force-dynamic"

// GET - Fetch cooperative's savings program enrollments
export async function GET() {
  try {
    const supabase = await createClient()
    const adminClient = createAdminClient()

    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Get organization admin
    const { data: orgAdmin } = await adminClient
      .from("organization_admins")
      .select("organization_id")
      .eq("user_id", user.id)
      .maybeSingle()

    if (!orgAdmin?.organization_id) {
      return NextResponse.json({ error: "Not authorized" }, { status: 403 })
    }

    // Fetch all enrollments for this cooperative's programs
    const { data: enrollments, error: enrollmentsError } = await adminClient
      .from("savings_program_enrollments")
      .select(`
        *,
        members (
          id,
          member_id,
          first_name,
          last_name,
          full_name,
          email,
          phone
        ),
        savings_programs:savings_program_id (
          id,
          program_name,
          description,
          is_active
        )
      `)
      .eq("organization_id", orgAdmin.organization_id)
      .order("created_at", { ascending: false })

    if (enrollmentsError) {
      console.error("Error fetching enrollments:", enrollmentsError)
      return NextResponse.json({ error: "Failed to fetch enrollments" }, { status: 500 })
    }

    // Group by status
    const byStatus = {
      active: enrollments?.filter((e) => e.status === "active") || [],
      paused: enrollments?.filter((e) => e.status === "paused") || [],
      completed: enrollments?.filter((e) => e.status === "completed") || [],
      cancelled: enrollments?.filter((e) => e.status === "cancelled") || [],
    }

    return NextResponse.json({
      enrollments: enrollments || [],
      byStatus,
      totalEnrollments: enrollments?.length || 0,
      activeEnrollments: byStatus.active.length,
    })
  } catch (error) {
    console.error("Error in enrollments GET:", error)
    return NextResponse.json({ error: "Failed to fetch enrollments" }, { status: 500 })
  }
}

// POST - Create a new savings program
export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const adminClient = createAdminClient()

    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Get organization admin
    const { data: orgAdmin } = await adminClient
      .from("organization_admins")
      .select("organization_id")
      .eq("user_id", user.id)
      .maybeSingle()

    if (!orgAdmin?.organization_id) {
      return NextResponse.json({ error: "Not authorized" }, { status: 403 })
    }

    const body = await request.json()
    const { name, description, targetAmount, minimumContribution, maximumMembers } = body

    if (!name || !targetAmount) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 })
    }

    if (targetAmount <= 0) {
      return NextResponse.json({ error: "Target amount must be greater than 0" }, { status: 400 })
    }

    // Create savings program — column is program_name not name
    const { data: program, error: programError } = await adminClient
      .from("savings_programs")
      .insert({
        organization_id: orgAdmin.organization_id,
        program_name: name.trim(),
        description: description?.trim() || "",
        minimum_contribution: minimumContribution || 0,
        max_participants: maximumMembers || null,
        is_active: true,
        enrollment_open: true,
        created_by: user.id,
        total_contributions_actual: 0,
      })
      .select()
      .single()

    if (programError) {
      console.error("Program creation error:", programError)
      return NextResponse.json({ error: "Failed to create program" }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      program,
      message: "Savings program created successfully",
    })
  } catch (error) {
    console.error("Error in enrollments POST:", error)
    return NextResponse.json({ error: "Failed to create program" }, { status: 500 })
  }
}
