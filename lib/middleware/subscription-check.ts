import { createClient, createAdminClient } from "@/lib/supabase/server"
import { Organization } from "@/lib/types"
import { isSubscriptionValid, validateSubscriptionStatus } from "@/lib/utils/subscription-access"

/**
 * Subscription middleware for server-side access control
 * Checks if the organization has an active subscription
 */

export interface SubscriptionCheckResult {
  valid: boolean
  organization: Organization | null
  reason?: string
  redirectTo?: string
  daysRemaining?: number
}

/**
 * Check if organization has valid subscription
 */
export async function checkSubscription(
  organizationId: string
): Promise<SubscriptionCheckResult> {
  const supabase = await createClient()

  // Get organization details
  const { data: organization, error } = await supabase
    .from("organizations")
    .select("*")
    .eq("id", organizationId)
    .single()

  if (error || !organization) {
    return {
      valid: false,
      organization: null,
      reason: "Organization not found",
      redirectTo: "/auth/login",
    }
  }

  // Check if organization is active
  if (organization.status !== "active") {
    return {
      valid: false,
      organization,
      reason: `Organization status is ${organization.status}`,
      redirectTo: "/auth/cooperative/pending",
    }
  }

  // Check subscription validity with detailed status
  const subscriptionStatus = validateSubscriptionStatus(organization)
  
  if (!subscriptionStatus.isValid) {
    // Auto-update status to expired if needed
    if (subscriptionStatus.shouldUpdateStatus) {
      await updateOrganizationToExpired(organizationId, subscriptionStatus.status)
    }
    
    return {
      valid: false,
      organization,
      reason: subscriptionStatus.status === "expired" 
        ? "Your trial or subscription has expired"
        : subscriptionStatus.status === "missing_end_date"
        ? "Subscription configuration error - please contact support"
        : "Subscription is not valid",
      redirectTo: "/subscription-expired",
    }
  }

  return {
    valid: true,
    organization,
    daysRemaining: subscriptionStatus.daysRemaining,
  }
}

/**
 * Update organization status to expired
 */
async function updateOrganizationToExpired(
  organizationId: string, 
  reason: string
): Promise<void> {
  try {
    const adminClient = createAdminClient()
    
    const { error } = await adminClient
      .from("organizations")
      .update({
        subscription_status: "expired",
        updated_at: new Date().toISOString(),
      })
      .eq("id", organizationId)
      .in("subscription_status", ["trial", "active"]) // Only update if currently trial/active
    
    if (error) {
      console.error("[v0] Failed to update organization to expired:", error)
    } else {
      console.log("[v0] Organization subscription expired:", {
        organizationId,
        reason,
        timestamp: new Date().toISOString(),
      })
    }
  } catch (error) {
    console.error("[v0] Error updating organization status:", error)
  }
}

/**
 * Get organization for current user
 */
export async function getOrganizationForUser(): Promise<Organization | null> {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return null

  // Try to get organization from cooperative_users
  const { data: cooperativeUser } = await supabase
    .from("cooperative_users")
    .select("organization_id")
    .eq("user_id", user.id)
    .single()

  if (cooperativeUser?.organization_id) {
    const { data: organization } = await supabase
      .from("organizations")
      .select("*")
      .eq("id", cooperativeUser.organization_id)
      .single()

    return organization
  }

  return null
}

/**
 * Check if user's organization has valid subscription
 */
export async function checkUserSubscription(): Promise<SubscriptionCheckResult> {
  const organization = await getOrganizationForUser()

  if (!organization) {
    return {
      valid: false,
      organization: null,
      reason: "No organization found for user",
      redirectTo: "/auth/login",
    }
  }

  return checkSubscription(organization.id)
}

/**
 * Require valid subscription - throws if invalid
 */
export async function requireValidSubscription(): Promise<Organization> {
  const result = await checkUserSubscription()

  if (!result.valid || !result.organization) {
    throw new Error(result.reason || "Invalid subscription")
  }

  return result.organization
}

/**
 * Check multiple organizations subscriptions (for super admin)
 */
export async function checkMultipleSubscriptions(
  organizationIds: string[]
): Promise<Map<string, SubscriptionCheckResult>> {
  const supabase = await createClient()
  const results = new Map<string, SubscriptionCheckResult>()

  const { data: organizations } = await supabase
    .from("organizations")
    .select("*")
    .in("id", organizationIds)

  if (!organizations) return results

  for (const org of organizations) {
    results.set(org.id, {
      valid: org.status === "active" && isSubscriptionValid(org),
      organization: org,
    })
  }

  return results
}
