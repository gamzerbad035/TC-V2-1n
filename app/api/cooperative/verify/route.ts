import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const registrationId = searchParams.get("registration_id")
    const cooperativeId = searchParams.get("cooperativeId")

    if (!registrationId && !cooperativeId) {
      return NextResponse.json({ error: "Registration ID or Cooperative ID required" }, { status: 400 })
    }

    const supabase = createAdminClient()

    let organization
    let error

    if (registrationId) {
      // Lookup by member_registration_id (preferred for member signup)
      const result = await supabase
        .from("organizations")
        .select("id, name, slug, cooperative_id, member_registration_id, status")
        .eq("member_registration_id", registrationId.trim().toUpperCase())
        .in("status", ["active", "approved"])
        .maybeSingle()
      organization = result.data
      error = result.error
    } else {
      // Fallback to cooperative_id (admin login)
      const result = await supabase
        .from("organizations")
        .select("id, name, slug, cooperative_id, member_registration_id, status")
        .eq("cooperative_id", cooperativeId!.trim().toUpperCase())
        .in("status", ["active", "approved"])
        .maybeSingle()
      organization = result.data
      error = result.error
    }

    if (error || !organization) {
      return NextResponse.json({ error: "Cooperative not found" }, { status: 404 })
    }

    return NextResponse.json({
      organization: {
        id: organization.id,
        name: organization.name,
        slug: organization.slug,
        cooperative_id: organization.cooperative_id,
        member_registration_id: organization.member_registration_id,
      },
    })
  } catch (error) {
    console.error("Verify cooperative error:", error)
    return NextResponse.json({ error: "An error occurred" }, { status: 500 })
  }
}
