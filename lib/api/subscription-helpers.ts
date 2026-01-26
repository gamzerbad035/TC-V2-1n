import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { Organization } from "@/lib/types"
import {
  canAddMember,
  canAddAdmin,
  canSendSMS,
  canAccessAdvancedReporting,
  canExportData,
  hasRoleBasedAccess,
  hasAuditTrail,
  canUseMultiBranch,
  canCreateCustomReports,
  hasAPIAccess,
  getFeatureRestrictionMessage,
} from "@/lib/utils/subscription-access"

/**
 * API helpers for enforcing subscription limits
 */

export interface ApiResponse<T = any> {
  success: boolean
  data?: T
  error?: string
  code?: string
}

/**
 * Create error response for subscription restrictions
 */
export function createSubscriptionError(
  message: string,
  code: string = "SUBSCRIPTION_LIMIT"
): NextResponse<ApiResponse> {
  return NextResponse.json(
    {
      success: false,
      error: message,
      code,
    },
    { status: 403 }
  )
}

/**
 * Check member limit before adding
 */
export async function checkMemberLimit(
  organization: Organization
): Promise<NextResponse<ApiResponse> | null> {
  const supabase = await createClient()

  // Get current member count
  const { count } = await supabase
    .from("members")
    .select("*", { count: "exact", head: true })
    .eq("organization_id", organization.id)
    .eq("status", "active")

  const currentCount = count || 0
  const access = canAddMember(organization, currentCount)

  if (!access.canAccess) {
    return createSubscriptionError(
      getFeatureRestrictionMessage(access),
      "MEMBER_LIMIT_REACHED"
    )
  }

  return null
}

/**
 * Check admin limit before adding
 */
export async function checkAdminLimit(
  organization: Organization
): Promise<NextResponse<ApiResponse> | null> {
  const supabase = await createClient()

  // Get current admin count
  const { count } = await supabase
    .from("cooperative_users")
    .select("*", { count: "exact", head: true })
    .eq("organization_id", organization.id)
    .eq("status", "active")

  const currentCount = count || 0
  const access = canAddAdmin(organization, currentCount)

  if (!access.canAccess) {
    return createSubscriptionError(
      getFeatureRestrictionMessage(access),
      "ADMIN_LIMIT_REACHED"
    )
  }

  return null
}

/**
 * Check SMS limit before sending
 */
export async function checkSMSLimit(
  organization: Organization
): Promise<NextResponse<ApiResponse> | null> {
  const supabase = await createClient()

  // Get current month SMS count from usage tracking
  const currentMonth = new Date().toISOString().substring(0, 7) // YYYY-MM

  const { data: usage } = await supabase
    .from("subscription_usage")
    .select("sms_sent_count")
    .eq("organization_id", organization.id)
    .eq("tracking_period", currentMonth)
    .single()

  const currentCount = usage?.sms_sent_count || 0
  const access = canSendSMS(organization, currentCount)

  if (!access.canAccess) {
    return createSubscriptionError(
      getFeatureRestrictionMessage(access),
      "SMS_LIMIT_REACHED"
    )
  }

  return null
}

/**
 * Check advanced reporting access
 */
export function checkAdvancedReportingAccess(
  organization: Organization
): NextResponse<ApiResponse> | null {
  const access = canAccessAdvancedReporting(organization)

  if (!access.canAccess) {
    return createSubscriptionError(
      getFeatureRestrictionMessage(access),
      "ADVANCED_REPORTING_RESTRICTED"
    )
  }

  return null
}

/**
 * Check data export access
 */
export function checkDataExportAccess(
  organization: Organization
): NextResponse<ApiResponse> | null {
  const access = canExportData(organization)

  if (!access.canAccess) {
    return createSubscriptionError(
      getFeatureRestrictionMessage(access),
      "DATA_EXPORT_RESTRICTED"
    )
  }

  return null
}

/**
 * Check role-based access
 */
export function checkRoleBasedAccessFeature(
  organization: Organization
): NextResponse<ApiResponse> | null {
  const access = hasRoleBasedAccess(organization)

  if (!access.canAccess) {
    return createSubscriptionError(
      getFeatureRestrictionMessage(access),
      "RBAC_RESTRICTED"
    )
  }

  return null
}

/**
 * Check audit trail access
 */
export function checkAuditTrailAccess(
  organization: Organization
): NextResponse<ApiResponse> | null {
  const access = hasAuditTrail(organization)

  if (!access.canAccess) {
    return createSubscriptionError(
      getFeatureRestrictionMessage(access),
      "AUDIT_TRAIL_RESTRICTED"
    )
  }

  return null
}

/**
 * Check multi-branch access
 */
export function checkMultiBranchAccess(
  organization: Organization
): NextResponse<ApiResponse> | null {
  const access = canUseMultiBranch(organization)

  if (!access.canAccess) {
    return createSubscriptionError(
      getFeatureRestrictionMessage(access),
      "MULTI_BRANCH_RESTRICTED"
    )
  }

  return null
}

/**
 * Check custom reports access
 */
export function checkCustomReportsAccess(
  organization: Organization
): NextResponse<ApiResponse> | null {
  const access = canCreateCustomReports(organization)

  if (!access.canAccess) {
    return createSubscriptionError(
      getFeatureRestrictionMessage(access),
      "CUSTOM_REPORTS_RESTRICTED"
    )
  }

  return null
}

/**
 * Check API access
 */
export function checkAPIAccessFeature(
  organization: Organization
): NextResponse<ApiResponse> | null {
  const access = hasAPIAccess(organization)

  if (!access.canAccess) {
    return createSubscriptionError(
      getFeatureRestrictionMessage(access),
      "API_ACCESS_RESTRICTED"
    )
  }

  return null
}

/**
 * Track SMS usage
 */
export async function trackSMSUsage(
  organizationId: string,
  count: number = 1
): Promise<void> {
  const supabase = await createClient()
  const currentMonth = new Date().toISOString().substring(0, 7)

  // Update or insert usage record
  const { data: existing } = await supabase
    .from("subscription_usage")
    .select("sms_sent_count")
    .eq("organization_id", organizationId)
    .eq("tracking_period", currentMonth)
    .single()

  if (existing) {
    await supabase
      .from("subscription_usage")
      .update({
        sms_sent_count: (existing.sms_sent_count || 0) + count,
        last_updated: new Date().toISOString(),
      })
      .eq("organization_id", organizationId)
      .eq("tracking_period", currentMonth)
  } else {
    await supabase.from("subscription_usage").insert({
      organization_id: organizationId,
      tracking_period: currentMonth,
      sms_sent_count: count,
    })
  }
}

/**
 * Get organization from request (helper for API routes)
 */
export async function getOrganizationFromRequest(): Promise<Organization | null> {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return null

  const { data: cooperativeUser } = await supabase
    .from("cooperative_users")
    .select("organization_id")
    .eq("user_id", user.id)
    .single()

  if (!cooperativeUser) return null

  const { data: organization } = await supabase
    .from("organizations")
    .select("*")
    .eq("id", cooperativeUser.organization_id)
    .single()

  return organization
}
