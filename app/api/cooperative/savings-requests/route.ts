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
        member:members!inner(
          id,
          first_name,
          last_name,
          email,
          organization_id
        ),
        enrollment:member_program_enrollments!inner(
          current_balance,
          savings_program:savings_programs(
            program_name
          )
        )
      `)
      .eq("member.organization_id", orgAdmin.organization_id)
      .order("created_at", { ascending: false })

    if (error) {
      console.error("[v0] Error fetching requests:", error)
      return NextResponse.json({ error: "Failed to fetch requests" }, { status: 500 })
    }

    return NextResponse.json({ requests })
  } catch (error) {
    console.error("[v0] Error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
