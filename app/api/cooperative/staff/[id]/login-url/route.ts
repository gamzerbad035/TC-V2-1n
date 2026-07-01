import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { randomBytes } from "crypto"

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id: staffId } = await params
    const supabase = await createClient()

    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Verify admin access
    const { data: orgAdmin } = await supabase
      .from("organization_admins")
      .select("organization_id")
      .eq("user_id", user.id)
      .single()

    if (!orgAdmin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Get staff member
    const { data: staff } = await supabase
      .from("cooperative_users")
      .select("*")
      .eq("id", staffId)
      .eq("organization_id", orgAdmin.organization_id)
      .single()

    if (!staff) {
      return NextResponse.json({ error: "Staff not found" }, { status: 404 })
    }

    // Get organization slug
    const { data: organization } = await supabase
      .from("organizations")
      .select("slug")
      .eq("id", orgAdmin.organization_id)
      .single()

    if (!organization) {
      return NextResponse.json({ error: "Organization not found" }, { status: 404 })
    }

    // Generate unique token
    const token = randomBytes(32).toString("hex")

    // Create login URL based on role
    const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"
    const loginUrl = `${baseUrl}/staff-login/${organization.slug}?token=${token}&role=${staff.role}`

    // Update staff member with login URL
    const { error: updateError } = await supabase
      .from("cooperative_users")
      .update({ login_url: loginUrl })
      .eq("id", staffId)

    if (updateError) {
      console.error("Error updating login URL:", updateError)
      return NextResponse.json({ error: "Failed to generate login URL" }, { status: 500 })
    }

    return NextResponse.json({ login_url: loginUrl })
  } catch (error) {
    console.error("Error generating login URL:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
