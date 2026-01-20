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

    // Get organization
    const { data: organization } = await supabase
      .from("organizations")
      .select("*")
      .eq("id", session.organizationId)
      .single()

    // Get services
    const { data: services } = await supabase
      .from("cooperative_services")
      .select("*")
      .eq("organization_id", session.organizationId)
      .eq("status", "active")
      .order("created_at", { ascending: false })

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
