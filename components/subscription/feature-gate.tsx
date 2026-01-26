"use client"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Lock, TrendingUp } from "lucide-react"
import Link from "next/link"
import type { ReactNode } from "react"

interface FeatureGateProps {
  hasAccess: boolean
  feature: string
  requiredPlan?: string
  children: ReactNode
  fallback?: ReactNode
  showUpgradePrompt?: boolean
}

export function FeatureGate({
  hasAccess,
  feature,
  requiredPlan = "Standard or Premium",
  children,
  fallback,
  showUpgradePrompt = true,
}: FeatureGateProps) {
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
    <Card className="border-orange-200 bg-orange-50/50">
      <CardHeader>
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-orange-100">
            <Lock className="h-5 w-5 text-orange-600" />
          </div>
          <div>
            <CardTitle className="text-lg text-orange-900">Premium Feature</CardTitle>
            <CardDescription className="text-orange-700">
              Upgrade to access {feature}
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-orange-800">
          This feature is available on <strong>{requiredPlan}</strong> plans. Upgrade your subscription to unlock this
          and other advanced features.
        </p>
        <Link href="/auth/cooperative/subscription">
          <Button className="w-full bg-orange-600 hover:bg-orange-700">
            <TrendingUp className="mr-2 h-4 w-4" />
            Upgrade Plan
          </Button>
        </Link>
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
