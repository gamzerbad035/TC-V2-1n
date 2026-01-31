import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { getMemberSession } from "@/lib/member-auth"

export async function GET() {
  try {
    const session = await getMemberSession()

    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const supabase = createAdminClient()

    // Get member
    const { data: member } = await supabase.from("members").select("*").eq("id", session.memberId).single()

    // Use cooperativeId from session (same as organizationId)
    const orgId = session.cooperativeId || session.organizationId

    // Get organization
    const { data: organization, error: orgError } = await supabase
      .from("organizations")
      .select("*")
      .eq("id", orgId)
      .single()
    
    if (orgError) {
      console.error("[v0] Error fetching organization:", orgError)
    }

    // Get services
    const { data: services, error: servicesError } = await supabase
      .from("cooperative_services")
      .select("*")
      .eq("organization_id", orgId)
      .eq("status", "active")
      .order("created_at", { ascending: false })
    
    if (servicesError) {
      console.error("[v0] Error fetching services:", servicesError)
    }

    return NextResponse.json({
      member,
      organization,
      services: services || [],
    })
  } catch (error) {
    console.error("Services API error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
