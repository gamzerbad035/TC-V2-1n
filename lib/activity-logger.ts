import { createAdminClient } from "@/lib/supabase/server"
import type { ActivityLog } from "./types"

export async function logActivity(data: Omit<ActivityLog, "id" | "created_at">) {
  try {
    const supabase = createAdminClient()

    const { error } = await supabase.from("staff_activity_logs").insert({
      organization_id: data.organization_id,
      user_id: data.user_id,
      member_id: data.member_id,
      staff_name: data.staff_name,
      staff_email: data.staff_email,
      staff_role: data.staff_role,
      action: data.action,
      action_category: data.action_category,
      target_type: data.target_type,
      target_id: data.target_id,
      target_name: data.target_name,
      details: data.details,
      ip_address: data.ip_address,
      user_agent: data.user_agent,
      session_id: data.session_id,
      is_platform_level: data.is_platform_level || false,
    })

    if (error) {
      console.error("[Activity Logger] Error:", error)
    }
  } catch (error) {
    console.error("[Activity Logger] Exception:", error)
  }
}

export async function logAuthActivity(
  userId: string,
  userName: string,
  userEmail: string,
  role: string,
  action: "login" | "logout" | "unauthorized_access" | "impersonation",
  details?: Record<string, any>,
) {
  // Platform-level admins have roles like "super_admin" or "support"
  const isPlatformLevel = role === "super_admin" || role === "support" || role.startsWith("platform_")
  
  await logActivity({
    user_id: userId,
    staff_name: userName,
    staff_email: userEmail,
    staff_role: role,
    action,
    action_category: "authentication",
    details,
    is_platform_level: isPlatformLevel,
  })
}
