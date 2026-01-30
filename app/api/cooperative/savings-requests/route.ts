import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"

export async function GET() {
  try {
    const supabase = await createClient()

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Get organization
    const { data: orgAdmin } = await supabase
      .from("organization_admins")
      .select("organization_id")
      .eq("user_id", user.id)
      .single()

    if (!orgAdmin) {
      return NextResponse.json({ error: "Not an admin" }, { status: 403 })
    }

    // Get all savings requests for this organization with member and enrollment details
    const { data: requests, error } = await supabase
      .from("savings_contribution_requests")
      .select(`
        *,
        member:members(
          id,
          full_name,
          email
        ),
        enrollment:member_program_enrollments(
          current_balance,
          savings_program:savings_programs(
            program_name
          )
        )
      `)
      .eq("organization_id", orgAdmin.organization_id)
      .order("created_at", { ascending: false })

    if (error) {
      console.error("[v0] Error fetching savings requests:", error)
      console.error("[v0] Error details:", JSON.stringify(error, null, 2))
      return NextResponse.json({ 
        error: "Failed to fetch requests",
        details: error.message 
      }, { status: 500 })
    }

    console.log("[v0] Successfully fetched", requests?.length || 0, "requests")

    return NextResponse.json({ requests: requests || [] })
  } catch (error) {
    console.error("[v0] Error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
