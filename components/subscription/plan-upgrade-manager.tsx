"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { CheckCircle2, X, AlertCircle, Loader2, TrendingUp, TrendingDown } from "lucide-react"
import { SUBSCRIPTION_PLANS, type SubscriptionPlan } from "@/lib/utils/subscription"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

interface PlanUpgradeManagerProps {
  currentPlan: SubscriptionPlan
  organizationId: string
  organizationName: string
}

export function PlanUpgradeManager({ currentPlan, organizationId, organizationName }: PlanUpgradeManagerProps) {
  const router = useRouter()
  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlan | null>(null)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isProcessing, setIsProcessing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const currentPlanDetails = SUBSCRIPTION_PLANS[currentPlan]
  const currentTier = currentPlanDetails.tier

  const handlePlanSelect = (plan: SubscriptionPlan) => {
    setSelectedPlan(plan)
    setIsDialogOpen(true)
    setError(null)
  }

  const handleConfirmChange = async () => {
    if (!selectedPlan) return

    setIsProcessing(true)
    setError(null)

    try {
      const response = await fetch("/api/cooperative/change-subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId,
          newPlan: selectedPlan,
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || "Failed to change subscription plan")
      }

      // Show success and refresh
      alert("Subscription change request submitted successfully! Please check your email for payment instructions.")
      setIsDialogOpen(false)
      router.refresh()
    } catch (err) {
      console.error("[v0] Subscription change error:", err)
      setError(err instanceof Error ? err.message : "An error occurred")
    } finally {
      setIsProcessing(false)
    }
  }

  const isUpgrade = (targetPlan: SubscriptionPlan): boolean => {
    const tierOrder = { trial: 0, basic: 1, standard: 2, premium: 3 }
    const targetTier = SUBSCRIPTION_PLANS[targetPlan].tier
    return tierOrder[targetTier] > tierOrder[currentTier]
  }

  const isDowngrade = (targetPlan: SubscriptionPlan): boolean => {
    const tierOrder = { trial: 0, basic: 1, standard: 2, premium: 3 }
    const targetTier = SUBSCRIPTION_PLANS[targetPlan].tier
    return tierOrder[targetTier] < tierOrder[currentTier]
  }

  return (
    <div className="space-y-6">
      {/* Current Plan Display */}
      <Card className="border-primary">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Current Plan</CardTitle>
              <CardDescription>{currentPlanDetails.name}</CardDescription>
            </div>
            <Badge variant="default" className="text-lg px-4 py-2">
              Active
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          <div className="text-3xl font-bold text-primary mb-4">
            ₦{currentPlanDetails.priceNaira.toLocaleString()}
            <span className="text-base font-normal text-muted-foreground ml-2">
              /{currentPlan.includes("monthly") ? "month" : "year"}
            </span>
          </div>
          <ul className="space-y-2">
            {currentPlanDetails.features.slice(0, 5).map((feature, idx) => (
              <li key={idx} className="flex items-start gap-2 text-sm">
                <CheckCircle2 className="h-4 w-4 text-green-600 mt-0.5 shrink-0" />
                <span>{feature}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      {/* Upgrade/Change Options */}
      <div>
        <h3 className="text-xl font-semibold mb-4">Available Plans</h3>
        <Tabs defaultValue="annual" className="w-full">
          <TabsList className="grid w-full grid-cols-2 mb-6">
            <TabsTrigger value="monthly">Monthly Billing</TabsTrigger>
            <TabsTrigger value="annual">
              Annual Billing
              <Badge variant="secondary" className="ml-2">
                Save More
              </Badge>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="monthly" className="space-y-4">
            {/* Basic Monthly */}
            {currentPlan !== "basic_monthly" && (
              <Card className={currentTier === "basic" ? "border-muted" : ""}>
                <CardContent className="flex items-center justify-between p-6">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      <h4 className="text-lg font-semibold">Basic - Monthly</h4>
                      {isDowngrade("basic_monthly") && (
                        <Badge variant="outline" className="text-orange-600 border-orange-600">
                          <TrendingDown className="h-3 w-3 mr-1" />
                          Downgrade
                        </Badge>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground mb-2">Up to 100 members</p>
                    <p className="text-2xl font-bold text-foreground">
                      ₦{SUBSCRIPTION_PLANS.basic_monthly.priceNaira.toLocaleString()}
                      <span className="text-sm font-normal text-muted-foreground">/month</span>
                    </p>
                  </div>
                  <Button
                    onClick={() => handlePlanSelect("basic_monthly")}
                    variant={isDowngrade("basic_monthly") ? "outline" : "default"}
                  >
                    {isDowngrade("basic_monthly") ? "Downgrade" : "Select"}
                  </Button>
                </CardContent>
              </Card>
            )}

            {/* Standard Monthly */}
            {currentPlan !== "standard_monthly" && (
              <Card className={currentTier === "standard" ? "border-primary" : ""}>
                <CardContent className="flex items-center justify-between p-6">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      <h4 className="text-lg font-semibold">Standard - Monthly</h4>
                      {isUpgrade("standard_monthly") && (
                        <Badge variant="outline" className="text-green-600 border-green-600">
                          <TrendingUp className="h-3 w-3 mr-1" />
                          Upgrade
                        </Badge>
                      )}
                      {isDowngrade("standard_monthly") && (
                        <Badge variant="outline" className="text-orange-600 border-orange-600">
                          <TrendingDown className="h-3 w-3 mr-1" />
                          Downgrade
                        </Badge>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground mb-2">Up to 500 members, SMS notifications</p>
                    <p className="text-2xl font-bold text-foreground">
                      ₦{SUBSCRIPTION_PLANS.standard_monthly.priceNaira.toLocaleString()}
                      <span className="text-sm font-normal text-muted-foreground">/month</span>
                    </p>
                  </div>
                  <Button
                    onClick={() => handlePlanSelect("standard_monthly")}
                    variant={isUpgrade("standard_monthly") ? "default" : "outline"}
                  >
                    {isUpgrade("standard_monthly") ? "Upgrade" : isDowngrade("standard_monthly") ? "Downgrade" : "Select"}
                  </Button>
                </CardContent>
              </Card>
            )}

            {/* Premium Monthly */}
            {currentPlan !== "premium_monthly" && (
              <Card>
                <CardContent className="flex items-center justify-between p-6">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      <h4 className="text-lg font-semibold">Premium - Monthly</h4>
                      {isUpgrade("premium_monthly") && (
                        <Badge variant="outline" className="text-green-600 border-green-600">
                          <TrendingUp className="h-3 w-3 mr-1" />
                          Upgrade
                        </Badge>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground mb-2">Unlimited members, all features</p>
                    <p className="text-2xl font-bold text-foreground">
                      ₦{SUBSCRIPTION_PLANS.premium_monthly.priceNaira.toLocaleString()}
                      <span className="text-sm font-normal text-muted-foreground">/month</span>
                    </p>
                  </div>
                  <Button onClick={() => handlePlanSelect("premium_monthly")}>
                    {isUpgrade("premium_monthly") ? "Upgrade" : "Select"}
                  </Button>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="annual" className="space-y-4">
            {/* Basic Annual */}
            {currentPlan !== "basic_annual" && (
              <Card>
                <CardContent className="flex items-center justify-between p-6">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      <h4 className="text-lg font-semibold">Basic - Annual</h4>
                      {isDowngrade("basic_annual") && (
                        <Badge variant="outline" className="text-orange-600 border-orange-600">
                          <TrendingDown className="h-3 w-3 mr-1" />
                          Downgrade
                        </Badge>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground mb-2">Up to 100 members</p>
                    <p className="text-2xl font-bold text-foreground">
                      ₦{SUBSCRIPTION_PLANS.basic_annual.priceNaira.toLocaleString()}
                      <span className="text-sm font-normal text-muted-foreground">/year</span>
                    </p>
                  </div>
                  <Button
                    onClick={() => handlePlanSelect("basic_annual")}
                    variant={isDowngrade("basic_annual") ? "outline" : "default"}
                  >
                    {isDowngrade("basic_annual") ? "Downgrade" : "Select"}
                  </Button>
                </CardContent>
              </Card>
            )}

            {/* Standard Annual */}
            {currentPlan !== "standard_annual" && (
              <Card className="border-primary">
                <CardContent className="flex items-center justify-between p-6">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      <h4 className="text-lg font-semibold">Standard - Annual</h4>
                      <Badge className="bg-primary">Most Popular</Badge>
                      {isUpgrade("standard_annual") && (
                        <Badge variant="outline" className="text-green-600 border-green-600">
                          <TrendingUp className="h-3 w-3 mr-1" />
                          Upgrade
                        </Badge>
                      )}
                      {isDowngrade("standard_annual") && (
                        <Badge variant="outline" className="text-orange-600 border-orange-600">
                          <TrendingDown className="h-3 w-3 mr-1" />
                          Downgrade
                        </Badge>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground mb-2">Up to 500 members, SMS notifications</p>
                    <p className="text-2xl font-bold text-foreground">
                      ₦{SUBSCRIPTION_PLANS.standard_annual.priceNaira.toLocaleString()}
                      <span className="text-sm font-normal text-muted-foreground">/year</span>
                    </p>
                    <p className="text-xs text-green-600 font-medium mt-1">
                      Save ₦{SUBSCRIPTION_PLANS.standard_annual.savings?.toLocaleString()}!
                    </p>
                  </div>
                  <Button
                    onClick={() => handlePlanSelect("standard_annual")}
                    variant={isUpgrade("standard_annual") ? "default" : "outline"}
                  >
                    {isUpgrade("standard_annual") ? "Upgrade" : isDowngrade("standard_annual") ? "Downgrade" : "Select"}
                  </Button>
                </CardContent>
              </Card>
            )}

            {/* Premium Annual */}
            {currentPlan !== "premium_annual" && (
              <Card>
                <CardContent className="flex items-center justify-between p-6">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      <h4 className="text-lg font-semibold">Premium - Annual</h4>
                      {isUpgrade("premium_annual") && (
                        <Badge variant="outline" className="text-green-600 border-green-600">
                          <TrendingUp className="h-3 w-3 mr-1" />
                          Upgrade
                        </Badge>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground mb-2">Unlimited members, all features</p>
                    <p className="text-2xl font-bold text-foreground">
                      ₦{SUBSCRIPTION_PLANS.premium_annual.priceNaira.toLocaleString()}
                      <span className="text-sm font-normal text-muted-foreground">/year</span>
                    </p>
                    <p className="text-xs text-green-600 font-medium mt-1">
                      Save ₦{SUBSCRIPTION_PLANS.premium_annual.savings?.toLocaleString()}!
                    </p>
                  </div>
                  <Button onClick={() => handlePlanSelect("premium_annual")}>
                    {isUpgrade("premium_annual") ? "Upgrade" : "Select"}
                  </Button>
                </CardContent>
              </Card>
            )}
          </TabsContent>
        </Tabs>
      </div>

      {/* Confirmation Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {selectedPlan && isUpgrade(selectedPlan) ? "Upgrade" : "Change"} Subscription Plan?
            </DialogTitle>
            <DialogDescription>
              You are about to {selectedPlan && isUpgrade(selectedPlan) ? "upgrade" : "change"} from{" "}
              <strong>{currentPlanDetails.name}</strong> to{" "}
              <strong>{selectedPlan && SUBSCRIPTION_PLANS[selectedPlan].name}</strong>.
            </DialogDescription>
          </DialogHeader>

          {selectedPlan && (
            <div className="space-y-4">
              <div className="rounded-lg border p-4 bg-muted/50">
                <div className="flex justify-between mb-2">
                  <span className="text-sm text-muted-foreground">Current Plan</span>
                  <span className="font-medium">₦{currentPlanDetails.priceNaira.toLocaleString()}</span>
                </div>
                <div className="flex justify-between mb-2">
                  <span className="text-sm text-muted-foreground">New Plan</span>
                  <span className="font-medium">₦{SUBSCRIPTION_PLANS[selectedPlan].priceNaira.toLocaleString()}</span>
                </div>
                <div className="flex justify-between pt-2 border-t">
                  <span className="font-semibold">
                    {isUpgrade(selectedPlan) ? "Additional" : "New"} Amount
                  </span>
                  <span className="font-bold text-primary">
                    ₦{SUBSCRIPTION_PLANS[selectedPlan].priceNaira.toLocaleString()}
                  </span>
                </div>
              </div>

              {error && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              <Alert>
                <AlertCircle className="h-4 w-4" />
                <AlertDescription className="text-sm">
                  After confirming, you'll receive payment instructions via email. Your plan will be updated once
                  payment is verified.
                </AlertDescription>
              </Alert>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDialogOpen(false)} disabled={isProcessing}>
              Cancel
            </Button>
            <Button onClick={handleConfirmChange} disabled={isProcessing}>
              {isProcessing ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Processing...
                </>
              ) : (
                "Confirm Change"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
