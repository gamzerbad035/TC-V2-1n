"use client"

import { useState, useEffect } from "react"
import type { SubscriptionPlan } from "@/lib/types"
import { SUBSCRIPTION_PLANS } from "@/lib/utils/subscription"
import {
  hasFeatureAccess,
  canAddMember,
  canAddAdmin,
  canSendSMS,
  canAccessAdvancedReporting,
  canAccessRoleBasedAccess,
  canAccessAuditTrail,
  canAccessMultiBranch,
  canAccessAPIIntegration,
  canAccessCustomBranding,
} from "@/lib/utils/subscription-access"

interface SubscriptionData {
  plan: SubscriptionPlan
  status: string
  memberCount: number
  adminCount: number
  smsUsed: number
}

export function useSubscription(organizationId?: string) {
  const [subscription, setSubscription] = useState<SubscriptionData | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!organizationId) {
      setIsLoading(false)
      return
    }

    const fetchSubscription = async () => {
      try {
        const response = await fetch(`/api/cooperative/subscription?organizationId=${organizationId}`)
        if (!response.ok) {
          throw new Error("Failed to fetch subscription")
        }
        const data = await response.json()
        setSubscription(data)
      } catch (err) {
        console.error("[v0] Error fetching subscription:", err)
        setError(err instanceof Error ? err.message : "An error occurred")
      } finally {
        setIsLoading(false)
      }
    }

    fetchSubscription()
  }, [organizationId])

  const planDetails = subscription ? SUBSCRIPTION_PLANS[subscription.plan] : null

  return {
    subscription,
    planDetails,
    isLoading,
    error,
    // Feature checks
    hasFeature: (feature: string) => (subscription ? hasFeatureAccess(subscription.plan, feature) : false),
    canAddMember: () =>
      subscription ? canAddMember(subscription.plan, subscription.memberCount) : { allowed: false, reason: "No subscription" },
    canAddAdmin: () =>
      subscription ? canAddAdmin(subscription.plan, subscription.adminCount) : { allowed: false, reason: "No subscription" },
    canSendSMS: () =>
      subscription ? canSendSMS(subscription.plan, subscription.smsUsed) : { allowed: false, reason: "No subscription" },
    canAccessAdvancedReporting: () => (subscription ? canAccessAdvancedReporting(subscription.plan) : false),
    canAccessRoleBasedAccess: () => (subscription ? canAccessRoleBasedAccess(subscription.plan) : false),
    canAccessAuditTrail: () => (subscription ? canAccessAuditTrail(subscription.plan) : false),
    canAccessMultiBranch: () => (subscription ? canAccessMultiBranch(subscription.plan) : false),
    canAccessAPIIntegration: () => (subscription ? canAccessAPIIntegration(subscription.plan) : false),
    canAccessCustomBranding: () => (subscription ? canAccessCustomBranding(subscription.plan) : false),
  }
}
