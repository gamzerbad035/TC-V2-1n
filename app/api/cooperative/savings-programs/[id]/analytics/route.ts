import { createClient } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    console.log("[v0] Analytics API called for program:", params.id)
    const supabase = await createClient()
    const programId = params.id

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      console.log("[v0] No user found")
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    console.log("[v0] User ID:", user.id)

    // Get program and verify admin access
    const { data: program, error: programError } = await supabase
      .from("savings_programs")
      .select("organization_id, program_name")
      .eq("id", programId)
      .single()

    if (programError) {
      console.error("[v0] Error fetching program:", programError)
    }

    if (!program) {
      console.log("[v0] Program not found:", programId)
      return NextResponse.json({ error: "Program not found" }, { status: 404 })
    }

    console.log("[v0] Program found:", program.program_name, "Org:", program.organization_id)

    // Verify admin
    const { data: admin, error: adminError } = await supabase
      .from("organization_admins")
      .select("*")
      .eq("organization_id", program.organization_id)
      .eq("user_id", user.id)
      .single()

    if (adminError) {
      console.error("[v0] Error checking admin:", adminError)
    }

    if (!admin) {
      console.log("[v0] User is not admin of this organization")
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 })
    }

    console.log("[v0] Admin verified")

    // Fetch comprehensive analytics
    console.log("[v0] Fetching analytics...")
    const { data: analytics, error: analyticsError } = await supabase
      .from("savings_program_analytics")
      .select("*")
      .eq("program_id", programId)
      .single()

    if (analyticsError) {
      console.error("[v0] Analytics error:", analyticsError)
    }
    console.log("[v0] Analytics found:", !!analytics)

    // Fetch member enrollments with details
    console.log("[v0] Fetching enrollments...")
    const { data: enrollments, error: enrollmentError } = await supabase
      .from("member_program_enrollments")
      .select(`
        *,
        members:member_id (
          id,
          full_name,
          email,
          phone,
          member_number,
          status
        )
      `)
      .eq("program_id", programId)
      .order("enrollment_date", { ascending: false })

    if (enrollmentError) {
      console.error("[v0] Enrollments error:", enrollmentError)
    }
    console.log("[v0] Enrollments found:", enrollments?.length || 0)

    // Fetch recent contributions
    console.log("[v0] Fetching contributions...")
    const { data: recentContributions, error: contributionsError } = await supabase
      .from("savings_contributions")
      .select(`
        *,
        members:member_id (
          full_name,
          member_number
        )
      `)
      .eq("program_id", programId)
      .order("contribution_date", { ascending: false })
      .limit(50)

    if (contributionsError) {
      console.error("[v0] Contributions error:", contributionsError)
    }
    console.log("[v0] Contributions found:", recentContributions?.length || 0)

    // Calculate contribution trends (last 12 months)
    const { data: contributionTrends } = await supabase.rpc(
      "get_contribution_trends",
      {
        p_program_id: programId,
        p_months: 12,
      }
    ).catch((err) => {
      console.error("[v0] Contribution trends error:", err)
      return { data: [] }
    })

    console.log("[v0] Returning analytics data")
    return NextResponse.json({
      analytics,
      enrollments: enrollments || [],
      recentContributions: recentContributions || [],
      contributionTrends: contributionTrends || [],
    })
  } catch (error: any) {
    console.error("[v0] Error fetching program analytics:", error)
    return NextResponse.json(
      { 
        error: "Failed to fetch analytics",
        details: error.message || "Unknown error"
      },
      { status: 500 }
    )
  }
}
