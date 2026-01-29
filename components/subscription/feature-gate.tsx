"use client"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Lock, TrendingUp, Sparkles, CheckCircle } from "lucide-react"
import Link from "next/link"
import type { ReactNode } from "react"
import { canAccessFeature, type FeatureKey } from "@/lib/utils/feature-restrictions"
import type { SubscriptionPlan } from "@/lib/utils/subscription"

interface FeatureGateProps {
  hasAccess?: boolean
  feature?: string
  requiredPlan?: string
  children: ReactNode
  fallback?: ReactNode
  showUpgradePrompt?: boolean
  // New props for automatic feature checking
  subscriptionPlan?: SubscriptionPlan
  featureKey?: FeatureKey
}

export function FeatureGate({
  hasAccess: manualAccess,
  feature,
  requiredPlan = "Standard or Premium",
  children,
  fallback,
  showUpgradePrompt = true,
  subscriptionPlan,
  featureKey,
}: FeatureGateProps) {
  // Use automatic feature checking if subscriptionPlan and featureKey provided
  let hasAccess = manualAccess ?? true
  let accessReason = ""
  let requiredTier = requiredPlan

  if (subscriptionPlan && featureKey) {
    const access = canAccessFeature(subscriptionPlan, featureKey)
    hasAccess = access.hasAccess
    accessReason = access.reason || ""
    requiredTier = access.requiredTier
      ? `${access.requiredTier.charAt(0).toUpperCase() + access.requiredTier.slice(1)} Plan`
      : requiredPlan

    console.log("[v0] FeatureGate check:", {
      subscriptionPlan,
      featureKey,
      hasAccess,
      reason: accessReason,
    })
  }

  if (hasAccess) {
    return <>{children}</>
  }

  if (fallback) {
    return <>{fallback}</>
  }

  if (!showUpgradePrompt) {
    return null
  }

  return (
    <Card className="border-orange-200 bg-gradient-to-br from-orange-50 to-amber-50">
      <CardHeader>
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-orange-100">
              <Lock className="h-5 w-5 text-orange-600" />
            </div>
            <div>
              <CardTitle className="text-lg text-orange-900">Feature Locked</CardTitle>
              <CardDescription className="text-orange-700">
                {accessReason || `Upgrade to access ${feature}`}
              </CardDescription>
            </div>
          </div>
          <Badge variant="outline" className="bg-primary text-primary-foreground border-primary">
            <Sparkles className="mr-1 h-3 w-3" />
            {requiredTier}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-orange-800">
          This feature is available on <strong>{requiredTier}</strong> plans. Upgrade your subscription to unlock this
          and other advanced features.
        </p>
        <div className="flex gap-3">
          <Link href="/auth/cooperative/subscription" className="flex-1">
            <Button className="w-full bg-orange-600 hover:bg-orange-700">
              <TrendingUp className="mr-2 h-4 w-4" />
              Upgrade Plan
            </Button>
          </Link>
          <Link href="/pricing" className="flex-1">
            <Button variant="outline" className="w-full bg-transparent">
              View Plans
            </Button>
          </Link>
        </div>
      </CardContent>
    </Card>
  )
}

interface FeatureBadgeProps {
  requiredPlan: string
  className?: string
}

export function FeatureBadge({ requiredPlan, className }: FeatureBadgeProps) {
  return (
    <Badge variant="secondary" className={className}>
      <Lock className="mr-1 h-3 w-3" />
      {requiredPlan}
    </Badge>
  )
}

interface UpgradeAlertProps {
  feature: string
  requiredPlan?: string
  onUpgrade?: () => void
}

export function UpgradeAlert({ feature, requiredPlan = "Standard or Premium", onUpgrade }: UpgradeAlertProps) {
  return (
    <Alert className="border-orange-200 bg-orange-50">
      <Lock className="h-4 w-4 text-orange-600" />
      <AlertTitle className="text-orange-900">Upgrade Required</AlertTitle>
      <AlertDescription className="text-orange-800">
        <p className="mb-3">
          {feature} is available on {requiredPlan} plans. Upgrade now to unlock this feature.
        </p>
        {onUpgrade ? (
          <Button size="sm" onClick={onUpgrade} className="bg-orange-600 hover:bg-orange-700">
            Upgrade Now
          </Button>
        ) : (
          <Link href="/auth/cooperative/subscription">
            <Button size="sm" className="bg-orange-600 hover:bg-orange-700">
              View Plans
            </Button>
          </Link>
        )}
      </AlertDescription>
    </Alert>
  )
}

interface FeatureListProps {
  subscriptionPlan: SubscriptionPlan
  features: Array<{ key: FeatureKey; label: string }>
  showLocked?: boolean
}

/**
 * Feature List Component
 * Displays a list of features with their access status
 */
export function FeatureList({ subscriptionPlan, features, showLocked = true }: FeatureListProps) {
  return (
    <div className="space-y-2">
      {features.map(({ key, label }) => {
        const access = canAccessFeature(subscriptionPlan, key)

        if (!access.hasAccess && !showLocked) {
          return null
        }

        return (
          <div
            key={key}
            className={`flex items-center justify-between p-3 rounded-lg border transition-colors ${
              access.hasAccess
                ? "bg-green-50 border-green-200 hover:bg-green-100"
                : "bg-gray-50 border-gray-200 hover:bg-gray-100"
            }`}
          >
            <div className="flex items-center gap-3">
              {access.hasAccess ? (
                <div className="h-5 w-5 rounded-full bg-green-600 flex items-center justify-center flex-shrink-0">
                  <CheckCircle className="h-3 w-3 text-white" />
                </div>
              ) : (
                <Lock className="h-5 w-5 text-gray-400 flex-shrink-0" />
              )}
              <span className={`text-sm font-medium ${access.hasAccess ? "text-green-900" : "text-gray-500"}`}>
                {label}
              </span>
            </div>
            {!access.hasAccess && access.requiredTier && (
              <Badge variant="outline" className="text-xs whitespace-nowrap">
                {access.requiredTier.charAt(0).toUpperCase() + access.requiredTier.slice(1)}+
              </Badge>
            )}
          </div>
        )
      })}
    </div>
  )
}
