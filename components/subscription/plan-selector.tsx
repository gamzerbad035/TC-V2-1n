"use client"

import { useState } from "react"
import { CheckCircle2, Info } from "lucide-react"
import { cn } from "@/lib/utils"
import { SUBSCRIPTION_PLANS, type SubscriptionPlan } from "@/lib/utils/subscription"
import { Badge } from "@/components/ui/badge"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"

interface PlanSelectorProps {
  selectedPlan: SubscriptionPlan
  onPlanChange: (plan: SubscriptionPlan) => void
  showTrial?: boolean
  className?: string
}

export function PlanSelector({ selectedPlan, onPlanChange, showTrial = false, className }: PlanSelectorProps) {
  const [billingCycle, setBillingCycle] = useState<"monthly" | "annual">(
    selectedPlan.includes("monthly") ? "monthly" : "annual"
  )

  const handleBillingCycleChange = (cycle: "monthly" | "annual") => {
    setBillingCycle(cycle)
    // Update selected plan to match new billing cycle if currently on a paid plan
    if (selectedPlan !== "trial") {
      const tier = selectedPlan.replace("_monthly", "").replace("_annual", "")
      onPlanChange(`${tier}_${cycle}` as SubscriptionPlan)
    }
  }

  const handlePlanSelect = (tier: "basic" | "standard" | "premium") => {
    const plan = `${tier}_${billingCycle}` as SubscriptionPlan
    onPlanChange(plan)
  }

  const currentPlanDetails = SUBSCRIPTION_PLANS[selectedPlan]

  return (
    <TooltipProvider>
      <div className={cn("space-y-6", className)}>
        {/* Trial Option */}
        {showTrial && (
          <div
            onClick={() => onPlanChange("trial")}
            className={cn(
              "cursor-pointer rounded-lg border-2 p-4 transition-all hover:shadow-md",
              selectedPlan === "trial"
                ? "border-blue-500 bg-blue-50"
                : "border-border hover:border-blue-300"
            )}
          >
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-lg font-semibold text-foreground">Free Trial</h4>
                  <Badge variant="secondary" className="bg-blue-100 text-blue-700">7 Days</Badge>
                </div>
                <p className="text-sm text-muted-foreground mt-1">
                  Try CoovantaOS with limited features before committing
                </p>
              </div>
              <div className="text-right">
                <div className="text-2xl font-bold text-blue-600">Free</div>
                <div className="text-xs text-muted-foreground">Up to 10 members</div>
              </div>
            </div>
          </div>
        )}

        {/* Billing Cycle Toggle */}
        <div className="flex justify-center">
          <div className="inline-flex rounded-lg border bg-muted p-1">
            <button
              type="button"
              onClick={() => handleBillingCycleChange("monthly")}
              className={cn(
                "px-4 py-2 rounded-md text-sm font-medium transition-colors",
                billingCycle === "monthly"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => handleBillingCycleChange("annual")}
              className={cn(
                "px-4 py-2 rounded-md text-sm font-medium transition-colors",
                billingCycle === "annual"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Annual
              <span className="ml-2 text-xs text-green-600 font-semibold">Save More</span>
            </button>
          </div>
        </div>

        {/* Plan Cards */}
        <div className="grid gap-4 md:grid-cols-3">
          {/* Basic Plan */}
          <PlanCard
            tier="basic"
            isSelected={selectedPlan.startsWith("basic")}
            billingCycle={billingCycle}
            onSelect={() => handlePlanSelect("basic")}
          />

          {/* Standard Plan */}
          <PlanCard
            tier="standard"
            isSelected={selectedPlan.startsWith("standard")}
            billingCycle={billingCycle}
            onSelect={() => handlePlanSelect("standard")}
            isPopular
          />

          {/* Premium Plan */}
          <PlanCard
            tier="premium"
            isSelected={selectedPlan.startsWith("premium")}
            billingCycle={billingCycle}
            onSelect={() => handlePlanSelect("premium")}
          />
        </div>

        {/* Selected Plan Summary */}
        <div className="rounded-lg border border-primary/20 bg-primary/5 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted-foreground">Selected Plan</p>
              <p className="text-lg font-bold text-primary">{currentPlanDetails.name}</p>
            </div>
            <div className="text-right">
              <p className="text-sm text-muted-foreground">Total Amount</p>
              <p className="text-2xl font-bold text-foreground">
                {currentPlanDetails.priceNaira === 0 
                  ? "Free" 
                  : `₦${currentPlanDetails.priceNaira.toLocaleString()}`}
              </p>
              {selectedPlan !== "trial" && (
                <p className="text-xs text-muted-foreground">
                  per {billingCycle === "monthly" ? "month" : "year"}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </TooltipProvider>
  )
}

interface PlanCardProps {
  tier: "basic" | "standard" | "premium"
  isSelected: boolean
  billingCycle: "monthly" | "annual"
  onSelect: () => void
  isPopular?: boolean
}

function PlanCard({ tier, isSelected, billingCycle, onSelect, isPopular }: PlanCardProps) {
  const planKey = `${tier}_${billingCycle}` as SubscriptionPlan
  const plan = SUBSCRIPTION_PLANS[planKey]
  
  const tierConfig = {
    basic: {
      title: "Basic",
      subtitle: "For small cooperatives",
      highlights: ["Up to 100 members", "Basic savings & loans", "Email support"],
    },
    standard: {
      title: "Standard",
      subtitle: "For growing cooperatives",
      highlights: ["Up to 500 members", "SMS notifications", "Advanced reporting", "5 admin users"],
    },
    premium: {
      title: "Premium",
      subtitle: "For large cooperatives",
      highlights: ["Unlimited members", "Unlimited SMS", "Custom reports", "Dedicated support"],
    },
  }

  const config = tierConfig[tier]
  const savings = "savings" in plan ? plan.savings : null

  return (
    <div
      onClick={onSelect}
      className={cn(
        "cursor-pointer rounded-lg border-2 p-6 transition-all hover:shadow-md relative",
        isSelected
          ? "border-primary bg-primary/5"
          : "border-border hover:border-primary/50"
      )}
    >
      {isPopular && (
        <div className="absolute -top-3 left-1/2 -translate-x-1/2">
          <span className="bg-primary text-primary-foreground px-3 py-1 rounded-full text-xs font-semibold">
            Most Popular
          </span>
        </div>
      )}
      <div className={cn("mb-4", isPopular && "pt-2")}>
        <h4 className="text-lg font-semibold text-foreground">{config.title}</h4>
        <p className="text-sm text-muted-foreground">{config.subtitle}</p>
      </div>
      <div className="mb-4">
        <div className="text-3xl font-bold text-foreground">
          ₦{plan.priceNaira.toLocaleString()}
        </div>
        <div className="text-sm text-muted-foreground">
          per {billingCycle === "monthly" ? "month" : "year"}
        </div>
        {billingCycle === "annual" && savings && (
          <div className="text-xs text-green-600 font-medium mt-1">
            Save ₦{savings.toLocaleString()}!
          </div>
        )}
      </div>
      <ul className="space-y-2 text-sm">
        {config.highlights.map((feature, i) => (
          <li key={i} className="flex items-start gap-2">
            <CheckCircle2 className="h-4 w-4 text-green-600 mt-0.5 shrink-0" />
            <span>{feature}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
