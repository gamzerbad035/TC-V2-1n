import { createClient } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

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
    const { data: program, error: programError } = await supabase
      .from("savings_programs")
      .select("organization_id, program_name")
      .eq("id", programId)
      .single()

    if (programError) {
      console.error("Error fetching program:", programError)
    }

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

    // Fetch comprehensive analytics
    const { data: analytics } = await supabase
      .from("savings_program_analytics")
      .select("*")
      .eq("program_id", programId)
      .single()

    // Fetch member enrollments with details — use member_id column (not member_number)
    const { data: enrollments, error: enrollmentError } = await supabase
      .from("member_program_enrollments")
      .select(`
        *,
        members:member_id (
          id,
          full_name,
          email,
          phone,
          member_id,
          status
        )
      `)
      .eq("program_id", programId)
      .order("enrollment_date", { ascending: false })

    if (enrollmentError) {
      console.error("Enrollments error:", enrollmentError)
    }

    // Fetch recent contributions — use member_id column
    const { data: recentContributions, error: contributionsError } = await supabase
      .from("savings_contributions")
      .select(`
        *,
        members:member_id (
          full_name,
          member_id
        )
      `)
      .eq("program_id", programId)
      .order("contribution_date", { ascending: false })
      .limit(50)

    if (contributionsError) {
      console.error("Contributions error:", contributionsError)
    }

    // Calculate contribution trends (last 12 months)
    const { data: contributionTrends } = await supabase.rpc(
      "get_contribution_trends",
      {
        p_program_id: programId,
        p_months: 12,
      }
    ).catch((err) => {
      console.error("Contribution trends error:", err)
      return { data: [] }
    })

    return NextResponse.json({
      analytics,
      enrollments: enrollments || [],
      recentContributions: recentContributions || [],
      contributionTrends: contributionTrends || [],
    })
  } catch (error: any) {
    console.error("Error fetching program analytics:", error)
    return NextResponse.json(
      { 
        error: "Failed to fetch analytics",
        details: error.message || "Unknown error"
      },
      { status: 500 }
    )
  }
}
