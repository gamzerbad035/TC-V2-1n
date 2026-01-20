import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { getMemberSession } from "@/lib/member-auth"

export async function GET(request: NextRequest, { params }: { params: Promise<{ serviceId: string }> }) {
  try {
    const session = await getMemberSession()

    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { serviceId } = await params
    const supabase = createAdminClient()

    // Get member
    const { data: member } = await supabase.from("members").select("*").eq("id", session.memberId).single()

    // Get organization
    const { data: organization } = await supabase
      .from("organizations")
      .select("*")
      .eq("id", session.organizationId)
      .single()

    // Get service
    const { data: service } = await supabase
      .from("cooperative_services")
      .select("*")
      .eq("id", serviceId)
      .eq("organization_id", session.organizationId)
      .single()

    return NextResponse.json({
      member,
      organization,
      service,
    })
  } catch (error) {
    console.error("Service detail error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
