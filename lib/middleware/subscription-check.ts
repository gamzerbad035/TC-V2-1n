import { createClient } from "@/lib/supabase/server"
import { Organization } from "@/lib/types"
import { isSubscriptionValid } from "@/lib/utils/subscription-access"

/**
 * Subscription middleware for server-side access control
 * Checks if the organization has an active subscription
 */

export interface SubscriptionCheckResult {
  valid: boolean
  organization: Organization | null
  reason?: string
  redirectTo?: string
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

  // Check subscription validity
  if (!isSubscriptionValid(organization)) {
    return {
      valid: false,
      organization,
      reason: "Subscription has expired",
      redirectTo: "/auth/cooperative/subscription",
    }
  }

  return {
    valid: true,
    organization,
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
