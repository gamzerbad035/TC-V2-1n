import { createClient } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = await createClient()
    const programId = params.id

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Get program and verify admin access
    const { data: program } = await supabase
      .from("savings_programs")
      .select("organization_id")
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

    // Fetch comprehensive analytics
    const { data: analytics } = await supabase
      .from("savings_program_analytics")
      .select("*")
      .eq("program_id", programId)
      .single()

    // Fetch member enrollments with details
    const { data: enrollments } = await supabase
      .from("member_program_enrollments")
      .select(`
        *,
        members:member_id (
          id,
          full_name,
          email,
          phone,
          member_number
        )
      `)
      .eq("program_id", programId)
      .order("enrollment_date", { ascending: false })

    // Fetch recent contributions
    const { data: recentContributions } = await supabase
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

    // Calculate contribution trends (last 12 months)
    const { data: contributionTrends } = await supabase.rpc(
      "get_contribution_trends",
      {
        p_program_id: programId,
        p_months: 12,
      }
    ).catch(() => ({ data: [] }))

    return NextResponse.json({
      analytics,
      enrollments: enrollments || [],
      recentContributions: recentContributions || [],
      contributionTrends: contributionTrends || [],
    })
  } catch (error) {
    console.error("Error fetching program analytics:", error)
    return NextResponse.json(
      { error: "Failed to fetch analytics" },
      { status: 500 }
    )
  }
}
