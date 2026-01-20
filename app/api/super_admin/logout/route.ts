import { NextResponse } from "next/server"
import { clearSuperAdminSession, getSuperAdminSession } from "@/lib/super-admin-auth"
import { createClient, createAdminClient } from "@/lib/supabase/server"

export async function POST() {
  try {
    // Get session before clearing
    const session = await getSuperAdminSession()
    
    if (session) {
      // Log logout activity
      const adminClient = createAdminClient()
      await adminClient.from("staff_activity_logs").insert({
        user_id: session.userId,
        staff_name: session.fullName,
        staff_email: session.email,
        staff_role: "super_admin",
        action: "Super Admin Logout",
        action_category: "authentication",
        is_platform_level: true,
      })
    }

    // Clear super admin session
    await clearSuperAdminSession()

    // Also sign out from Supabase Auth
    const supabase = await createClient()
    await supabase.auth.signOut()

    console.log("[v0] Super admin logged out:", session?.email || "unknown")

    return NextResponse.json({ success: true, message: "Logged out successfully" })
  } catch (error) {
    console.error("[v0] Logout error:", error)
    return NextResponse.json({ error: "Logout failed" }, { status: 500 })
  }
}
