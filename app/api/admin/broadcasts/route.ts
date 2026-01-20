import { type NextRequest, NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/server"

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const adminClient = createAdminClient()

    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { data: superAdmin } = await supabase.from("super_admins").select("full_name").eq("user_id", user.id).single()

    if (!superAdmin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await request.json()
    const { title, message, message_type, target_audience, send_email, is_system_wide } = body

    // Create broadcast
    const { data: broadcast, error } = await adminClient
      .from("broadcast_messages")
      .insert({
        sender_id: user.id,
        sender_name: superAdmin.full_name || "Super Admin",
        title,
        message,
        message_type,
        target_audience,
        send_email,
        is_system_wide,
        status: "sent",
        sent_at: new Date().toISOString(),
      })
      .select()
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    // Create notifications for all organization admins
    if (is_system_wide) {
      const { data: orgAdmins } = await adminClient.from("organization_admins").select("user_id, organization_id")

      if (orgAdmins && orgAdmins.length > 0) {
        const notifications = orgAdmins.map((admin) => ({
          user_id: admin.user_id,
          organization_id: admin.organization_id,
          title: `[System] ${title}`,
          message,
          notification_type: message_type === "alert" ? "alert" : "info",
        }))

        await adminClient.from("notifications").insert(notifications)
      }
    }

    return NextResponse.json({ broadcast })
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
