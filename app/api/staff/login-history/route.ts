import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { getStaffSession } from "@/lib/staff-auth"

export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  try {
    const session = await getStaffSession()
    
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    if (session.role !== "auditor" && session.role !== "admin") {
      return NextResponse.json({ error: "Forbidden - Auditor access required" }, { status: 403 })
    }

    const searchParams = request.nextUrl.searchParams
    const dateRange = searchParams.get("dateRange") || "7days"

    const supabase = createAdminClient()

    // Calculate date filter
    let dateFilter = new Date()
    switch (dateRange) {
      case "today":
        dateFilter.setHours(0, 0, 0, 0)
        break
      case "7days":
        dateFilter.setDate(dateFilter.getDate() - 7)
        break
      case "30days":
        dateFilter.setDate(dateFilter.getDate() - 30)
        break
      case "90days":
        dateFilter.setDate(dateFilter.getDate() - 90)
        break
      case "all":
        dateFilter = new Date("2000-01-01")
        break
    }

    const { data: history, error } = await supabase
      .from("login_history")
      .select("*")
      .eq("organization_id", session.organizationId)
      .gte("created_at", dateFilter.toISOString())
      .order("created_at", { ascending: false })
      .limit(500)

    if (error) {
      console.error("[v0] Login history fetch error:", error)
      return NextResponse.json({ error: "Failed to fetch login history" }, { status: 500 })
    }

    return NextResponse.json({ history: history || [] })
  } catch (error) {
    console.error("[v0] Login history API error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
