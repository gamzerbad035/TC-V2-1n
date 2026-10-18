import { createServerClient } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

export async function POST(request: Request) {
  try {
    const supabase = await createServerClient()
    const body = await request.json()
    const { applicationId, organizationId, status, adminNotes } = body

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Verify user is admin of this organization
    const { data: adminCheck } = await supabase
      .from("organization_admins")
      .select("id")
      .eq("user_id", user.id)
      .eq("organization_id", organizationId)
      .single()

    if (!adminCheck) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Update application
    const { data: application, error } = await supabase
      .from("service_applications")
      .update({
        status,
        admin_notes: adminNotes,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", applicationId)
      .eq("organization_id", organizationId)
      .select()
      .single()

    if (error) {
      console.error("[v0] Error updating application:", error)
      return NextResponse.json({ error: "Failed to update application" }, { status: 500 })
    }

    // Create notification for member
    const { data: appData } = await supabase
      .from("service_applications")
      .select("member_id, members(full_name), cooperative_services(service_name)")
      .eq("id", applicationId)
      .single()

    if (appData) {
      await supabase.from("notifications").insert({
        member_id: appData.member_id,
        organization_id: organizationId,
        type: "application_status",
        title: `Application ${status}`,
        message: `Your application for ${(Array.isArray(appData.cooperative_services) ? appData.cooperative_services[0]?.service_name : (appData.cooperative_services as { service_name?: string }).service_name)} has been ${status}`,
        link: `/member/applications`,
        is_read: false,
      })
    }

    return NextResponse.json({ application })
  } catch (error) {
    console.error("[v0] Error in review application API:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

