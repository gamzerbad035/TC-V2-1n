import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"

export async function GET() {
  try {
    const supabase = await createClient()

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Get admin info from organization_admins
    const { data: admin, error } = await supabase
      .from("organization_admins")
      .select("id, full_name, email, organization_id")
      .eq("user_id", user.id)
      .single()

    if (error || !admin) {
      console.error("[Admin Info] Admin not found:", { userId: user.id, error })
      return NextResponse.json({ error: "Admin not found" }, { status: 404 })
    }

    return NextResponse.json({ admin })
  } catch (error) {
    console.error("[Admin Info] Error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
