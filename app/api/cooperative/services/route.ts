import { createAdminClient } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

export async function POST(request: Request) {
  try {
    const adminClient = await createAdminClient()
    const body = await request.json()

    console.log("[v0] Creating service with body:", JSON.stringify(body, null, 2))

    const { organizationId, images, ...serviceData } = body

    if (!organizationId) {
      console.log("[v0] Missing organization ID")
      return NextResponse.json({ error: "Organization ID is required" }, { status: 400 })
    }

    // cooperative_services has single image_url column, use first image
    const insertData = {
      organization_id: organizationId,
      ...serviceData,
      image_url: images && images.length > 0 ? images[0] : null,
    }

    console.log("[v0] Inserting service:", JSON.stringify(insertData, null, 2))

    const { data: service, error } = await adminClient.from("cooperative_services").insert(insertData).select().single()

    if (error) {
      console.error("[v0] Error creating service:", error)
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    console.log("[v0] Service created:", service)
    return NextResponse.json({ service })
  } catch (error: any) {
    console.error("[v0] POST services error:", error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const organizationId = searchParams.get("organizationId")

    console.log("[v0] GET services for organization:", organizationId)

    if (!organizationId) {
      return NextResponse.json({ error: "Organization ID is required" }, { status: 400 })
    }

    const adminClient = await createAdminClient()

    const { data: services, error } = await adminClient
      .from("cooperative_services")
      .select("*")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false })

    if (error) {
      console.error("[v0] Error fetching services:", error)
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    console.log("[v0] Services fetched:", services?.length || 0)
    return NextResponse.json({ services: services || [] })
  } catch (error: any) {
    console.error("[v0] GET services error:", error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
