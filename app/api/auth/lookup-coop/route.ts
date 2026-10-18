import { type NextRequest, NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"

/**
 * GET /api/auth/lookup-coop?id=COOP12345678
 *
 * Resolves a cooperative ID (or slug) to the primary admin's email address
 * so the Cooperative ID login flow can call signInWithPassword without
 * requiring the user to type their email.
 *
 * Uses the service-role admin client so it works regardless of RLS.
 * Returns only the email and org name — no sensitive data is exposed.
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const coopId = searchParams.get("id")?.trim().toUpperCase()

    if (!coopId || !/^[A-Z0-9-]{3,100}$/.test(coopId)) {
      return NextResponse.json({ error: "Cooperative ID is required" }, { status: 400 })
    }

    const adminClient = createAdminClient()

    // Look up organization by cooperative_id or slug
    const { data: org, error: orgError } = await adminClient
      .from("organizations")
      .select("id, name, email, status, cooperative_id, slug")
      .or(`cooperative_id.eq.${coopId},slug.eq.${coopId.toLowerCase()}`)
      .maybeSingle()

    if (orgError || !org) {
      return NextResponse.json(
        { error: "Invalid Cooperative ID. Please check and try again." },
        { status: 404 },
      )
    }

    // Get the primary admin's email from organization_admins
    const { data: primaryAdmin } = await adminClient
      .from("organization_admins")
      .select("email, full_name")
      .eq("organization_id", org.id)
      .eq("is_primary", true)
      .maybeSingle()

    // Fall back to any admin if no primary is set
    const { data: anyAdmin } = primaryAdmin
      ? { data: null }
      : await adminClient
          .from("organization_admins")
          .select("email, full_name")
          .eq("organization_id", org.id)
          .limit(1)
          .maybeSingle()

    const adminEmail = primaryAdmin?.email || anyAdmin?.email || org.email

    if (!adminEmail) {
      return NextResponse.json(
        { error: "No administrator account found for this cooperative. Contact support." },
        { status: 404 },
      )
    }

    return NextResponse.json({
      adminEmail,
      orgName: org.name,
      orgStatus: org.status,
      cooperativeId: org.cooperative_id,
    })
  } catch (error) {
    console.error("[v0] lookup-coop error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

