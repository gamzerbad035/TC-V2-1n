import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const cooperativeId = searchParams.get("cooperativeId")

    if (!cooperativeId) {
      return NextResponse.json({ error: "Cooperative ID required" }, { status: 400 })
    }

    const supabase = createAdminClient()

    const { data: organization, error } = await supabase
      .from("organizations")
      .select("id, name, slug, cooperative_id, status")
      .eq("cooperative_id", cooperativeId.trim().toUpperCase())
      .in("status", ["active", "approved"])
      .maybeSingle()

    if (error || !organization) {
      return NextResponse.json({ error: "Cooperative not found" }, { status: 404 })
    }

    return NextResponse.json({
      cooperative: {
        id: organization.id,
        name: organization.name,
        slug: organization.slug,
        cooperative_id: organization.cooperative_id,
      },
    })
  } catch (error) {
    console.error("Verify cooperative error:", error)
    return NextResponse.json({ error: "An error occurred" }, { status: 500 })
  }
}
