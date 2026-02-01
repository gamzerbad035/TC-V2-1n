import { createClient } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

export async function GET(request: Request) {
  try {
    const supabase = await createClient()
    const { searchParams } = new URL(request.url)
    const orgId = searchParams.get("org_id")

    if (!orgId) {
      return NextResponse.json({ error: "Organization ID is required" }, { status: 400 })
    }

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Fetch ALL active programs regardless of enrollment status
    // Members should see all programs to stay informed
    const { data: programs, error } = await supabase
      .from("savings_programs")
      .select("*")
      .eq("organization_id", orgId)
      .eq("is_active", true)
      .order("created_at", { ascending: false })

    if (error) {
      console.error("Error fetching savings programs:", error)
      throw error
    }

    console.log("[v0] Fetched savings programs:", {
      orgId,
      count: programs?.length || 0,
      programs: programs?.map(p => ({ id: p.id, name: p.program_name, enrollment_open: p.enrollment_open }))
    })

    return NextResponse.json(programs || [])
  } catch (error) {
    console.error("Error fetching savings programs:", error)
    return NextResponse.json({ error: "Failed to fetch savings programs" }, { status: 500 })
  }
}
