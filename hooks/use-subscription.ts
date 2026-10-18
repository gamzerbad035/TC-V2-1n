"use client"

import { useState, useEffect } from "react"
import type { SubscriptionPlan } from "@/lib/types"
import { SUBSCRIPTION_PLANS } from "@/lib/utils/subscription"
import { getSubscriptionLimits } from "@/lib/utils/subscription-access"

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

  const limits = getSubscriptionLimits(subscription?.plan || "trial")
  const active = !!subscription && ["active", "trial"].includes(subscription.status)
  const check = (allowed: boolean) => ({ allowed: active && allowed, reason: active && allowed ? undefined : "Your subscription does not include this feature" })
  return {
    subscription, planDetails, isLoading, error,
    hasFeature: (feature: string) => active && feature in limits && limits[feature as keyof typeof limits] === true,
    canAddMember: () => check(limits.maxMembers === null || (subscription?.memberCount || 0) < limits.maxMembers),
    canAddAdmin: () => check(limits.maxAdmins === null || (subscription?.adminCount || 0) < limits.maxAdmins),
    canSendSMS: () => check(limits.hasSMSNotifications && (limits.smsLimit === null || (subscription?.smsUsed || 0) < limits.smsLimit)),
    canAccessAdvancedReporting: () => active && limits.hasAdvancedReporting,
    canAccessRoleBasedAccess: () => active && limits.hasRoleBasedAccess,
    canAccessAuditTrail: () => active && limits.hasAuditTrail,
    canAccessMultiBranch: () => active && limits.hasMultiBranch,
    canAccessAPIIntegration: () => active && limits.hasAPIAccess,
    canAccessCustomBranding: () => active && limits.hasCustomBranding,
  }
}
