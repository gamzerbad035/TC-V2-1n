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

    // Fetch active programs with open enrollment
    const { data: programs, error } = await supabase
      .from("savings_programs")
      .select("*")
      .eq("organization_id", orgId)
      .eq("is_active", true)
      .eq("enrollment_open", true)
      .order("created_at", { ascending: false })

    if (error) throw error

    return NextResponse.json(programs || [])
  } catch (error) {
    console.error("Error fetching savings programs:", error)
    return NextResponse.json({ error: "Failed to fetch savings programs" }, { status: 500 })
  }
}
