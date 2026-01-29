import { createAdminClient } from "@/lib/supabase/admin"

interface AuditLogParams {
  organizationId: string
  userId?: string
  actorName: string
  actorType: "admin" | "member" | "staff" | "system"
  action: string
  actionType: "create" | "update" | "delete" | "approve" | "reject" | "login" | "logout" | "view" | "export" | "other"
  actionCategory:
    | "member"
    | "loan"
    | "transaction"
    | "deposit"
    | "withdrawal"
    | "settings"
    | "subscription"
    | "staff"
    | "auth"
    | "report"
    | "sms"
    | "other"
  actionDescription?: string
  targetId?: string
  targetType?: string
  targetName?: string
  details?: Record<string, unknown>
  ipAddress?: string
  userAgent?: string
}

/**
 * Log an activity to the system_activity_logs table
 * This creates a comprehensive audit trail for accountability
 */
export async function logActivity(params: AuditLogParams): Promise<void> {
  try {
    const supabase = createAdminClient()

    const { error } = await supabase.from("system_activity_logs").insert({
      organization_id: params.organizationId,
      user_id: params.userId,
      actor_name: params.actorName,
      actor_type: params.actorType,
      action: params.action,
      action_type: params.actionType,
      action_category: params.actionCategory,
      action_description: params.actionDescription,
      target_id: params.targetId,
      target_type: params.targetType,
      target_name: params.targetName,
      details: params.details || null,
      ip_address: params.ipAddress,
      user_agent: params.userAgent,
    })

    if (error) {
      console.error("[Audit Logger] Failed to log activity:", error)
      // Don't throw - audit logging should not break the main flow
    }
  } catch (error) {
    console.error("[Audit Logger] Exception while logging activity:", error)
    // Silent fail - audit logging should not break the main flow
  }
}

/**
 * Helper function to extract IP address from request headers
 */
export function getClientIp(headers: Headers): string | undefined {
  return (
    headers.get("x-forwarded-for")?.split(",")[0] ||
    headers.get("x-real-ip") ||
    headers.get("cf-connecting-ip") ||
    undefined
  )
}

/**
 * Helper function to get user agent from request headers
 */
export function getUserAgent(headers: Headers): string | undefined {
  return headers.get("user-agent") || undefined
}
