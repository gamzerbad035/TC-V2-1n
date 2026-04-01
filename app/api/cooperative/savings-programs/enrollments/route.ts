import { createAdminClient } from "@/lib/supabase/server"
import { getCooperativeSession } from "@/lib/cooperative-auth"
import { NextResponse } from "next/server"

export const dynamic = "force-dynamic"

// GET - Fetch cooperative's savings program enrollments
export async function GET() {
  try {
    const session = await getCooperativeSession()

    if (!session || !session.organizationId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const supabase = createAdminClient()

    // Fetch all enrollments for this cooperative's programs
    const { data: enrollments, error: enrollmentsError } = await supabase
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
        savings_programs (
          id,
          name,
          description,
          target_amount,
          status
        )
      `)
      .eq("organization_id", session.organizationId)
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
    const session = await getCooperativeSession()

    if (!session || !session.organizationId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await request.json()
    const { name, description, targetAmount, minimumContribution, maximumMembers } = body

    if (!name || !targetAmount) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 })
    }

    if (targetAmount <= 0) {
      return NextResponse.json({ error: "Target amount must be greater than 0" }, { status: 400 })
    }

    const supabase = createAdminClient()

    // Create savings program
    const { data: program, error: programError } = await supabase
      .from("savings_programs")
      .insert({
        organization_id: session.organizationId,
        name: name.trim(),
        description: description?.trim() || "",
        target_amount: targetAmount,
        minimum_contribution: minimumContribution || 0,
        maximum_members: maximumMembers || null,
        status: "active",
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
