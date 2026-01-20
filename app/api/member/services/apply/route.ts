import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { getMemberSession } from "@/lib/member-auth"

export async function POST(request: NextRequest) {
  try {
    const session = await getMemberSession()

    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { serviceId, notes } = await request.json()

    if (!serviceId) {
      return NextResponse.json({ error: "Service ID required" }, { status: 400 })
    }

    const supabase = createAdminClient()

    // Verify service exists and belongs to member's cooperative
    const { data: service } = await supabase
      .from("cooperative_services")
      .select("*")
      .eq("id", serviceId)
      .eq("organization_id", session.organizationId)
      .eq("status", "active")
      .single()

    if (!service) {
      return NextResponse.json({ error: "Service not found" }, { status: 404 })
    }

    // Check for existing pending application
    const { data: existingApp } = await supabase
      .from("service_applications")
      .select("id")
      .eq("member_id", session.memberId)
      .eq("service_id", serviceId)
      .eq("status", "pending")
      .maybeSingle()

    if (existingApp) {
      return NextResponse.json({ error: "You already have a pending application for this service" }, { status: 400 })
    }

    // Create application
    const { data: application, error } = await supabase
      .from("service_applications")
      .insert({
        member_id: session.memberId,
        organization_id: session.organizationId,
        service_id: serviceId,
        status: "pending",
        application_date: new Date().toISOString(),
        notes: notes || null,
      })
      .select()
      .single()

    if (error) {
      console.error("Application creation error:", error)
      return NextResponse.json({ error: "Failed to submit application" }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      application,
    })
  } catch (error) {
    console.error("Service apply error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
