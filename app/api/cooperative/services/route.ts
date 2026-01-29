import { createAdminClient } from "@/lib/supabase/server"
import { NextResponse } from "next/server"

export async function POST(request: Request) {
  try {
    const adminClient = await createAdminClient()
    const body = await request.json()

    const { organizationId, images, ...serviceData } = body

    if (!organizationId) {
      return NextResponse.json({ error: "Organization ID is required" }, { status: 400 })
    }

    // cooperative_services has single image_url column, use first image
    const insertData = {
      organization_id: organizationId,
      ...serviceData,
      image_url: images && images.length > 0 ? images[0] : null,
    }

    const { data: service, error } = await adminClient.from("cooperative_services").insert(insertData).select().single()

    if (error) {
      console.error("Error creating service:", error)
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    return NextResponse.json({ service })
  } catch (error: any) {
    console.error("POST services error:", error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const organizationId = searchParams.get("organizationId")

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
      console.error("Error fetching services:", error)
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    return NextResponse.json({ services: services || [] })
  } catch (error: any) {
    console.error("GET services error:", error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
