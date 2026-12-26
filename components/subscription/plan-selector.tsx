"use client"

import {OfferPrice,useOffers} from "@/components/marketing/offers"
import { useState, type KeyboardEvent } from "react"
import { Check, CheckCircle2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { SUBSCRIPTION_PLANS, type SubscriptionPlan } from "@/lib/utils/subscription"
import { Badge } from "@/components/ui/badge"
import { TooltipProvider } from "@/components/ui/tooltip"

function selectWithKeyboard(event: KeyboardEvent<HTMLDivElement>) {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault()
    event.currentTarget.click()
  }
}

interface PlanSelectorProps {
  selectedPlan: SubscriptionPlan
  onPlanChange: (plan: SubscriptionPlan) => void
  showTrial?: boolean
  className?: string
}

export function PlanSelector({ selectedPlan, onPlanChange, showTrial = false, className }: PlanSelectorProps) {
  // The registration page can select a plan from the URL after mounting.
  const [trialCycle, setTrialCycle] = useState<"monthly" | "annual">("annual")
  const billingCycle = selectedPlan === "trial"
    ? trialCycle
    : selectedPlan.endsWith("_monthly") ? "monthly" : "annual"

  const handleBillingCycleChange = (cycle: "monthly" | "annual") => {
    setTrialCycle(cycle)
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
            role="button" tabIndex={0} aria-pressed={selectedPlan === "trial"} onKeyDown={selectWithKeyboard}
            onClick={() => { setTrialCycle(billingCycle); onPlanChange("trial") }}
            className={cn(
              "cursor-pointer rounded-xl border-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary p-4 transition-all hover:shadow-md",
              selectedPlan === "trial"
                ? "border-blue-500 bg-blue-50"
                : "border-border hover:border-blue-300"
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="text-base font-semibold text-foreground">Free trial</h4>
                  <Badge variant="secondary" className="bg-blue-100 text-blue-700">7 days</Badge>
                </div>
                <p className="text-sm text-muted-foreground mt-1">
                  Up to 10 members and one administrator. No payment required.
                </p>
              </div>
              <div className="text-right">
                <span className={cn("inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold",selectedPlan==="trial"?"bg-primary text-white":"bg-blue-50 text-blue-700")}>{selectedPlan==="trial"?<><Check className="size-3.5" /> Selected</>:"Select trial"}</span>
              </div>
            </div>
          </div>
        )}

        {/* Billing Cycle Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[#08275e]">Paid plans</h3>
          <div className="inline-flex rounded-lg border bg-muted p-1">
            <button
              type="button"
              aria-pressed={billingCycle === "monthly"}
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
              aria-pressed={billingCycle === "annual"}
              onClick={() => handleBillingCycleChange("annual")}
              className={cn(
                "px-4 py-2 rounded-md text-sm font-medium transition-colors",
                billingCycle === "annual"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Annual
            </button>
          </div>
        </div>

        {/* Plan Cards */}
        <div className="grid gap-x-4 gap-y-6 pt-2 md:grid-cols-3">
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

        {/* Selected plan summary */}
        <div className="rounded-lg border border-primary/20 bg-primary/5 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-medium text-muted-foreground">Selected plan</p>
              <p className="text-base font-semibold text-primary">{currentPlanDetails.name}</p>
            </div>
            <div className="text-right">
              <p className="text-sm text-muted-foreground">Plan price</p>
              <p className="text-xl font-semibold text-foreground">
                {selectedPlan === "trial"
                  ? "Free" 
                  : <OfferPrice plan={selectedPlan}/>}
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
  
  const tierConfig = {
    basic: {
      title: "Basic",
      subtitle: "For small cooperatives",
      highlights: ["Up to 100 members", "Savings, shares and loan records", "Email support"],
    },
    standard: {
      title: "Standard",
      subtitle: "For growing cooperatives",
      highlights: ["Up to 500 members", "Online loans and guarantors", "Payroll, welfare and AGMs", "500 member SMS units per month", "Advanced reporting", "5 admin users"],
    },
    premium: {
      title: "Premium",
      subtitle: "For large cooperatives",
      highlights: ["Unlimited members", "Unlimited SMS", "Custom reports", "Dedicated support"],
    },
  }

  const config = tierConfig[tier]
  const {data}=useOffers(false)
  const amount=(key:string)=>data?.prices?.[key]??data?.base?.[key]
  const monthly=amount(tier+"_monthly"), yearly=amount(tier+"_annual")
  const savings=monthly&&yearly?(monthly*12-yearly)/100:0

  return (
    <div
      role="button" tabIndex={0} aria-pressed={isSelected} onKeyDown={selectWithKeyboard}
      onClick={onSelect}
      className={cn(
        "relative min-w-0 cursor-pointer rounded-xl border-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary px-4 pb-4 pt-5 transition-all hover:shadow-md",
        isSelected
          ? "border-primary bg-primary/5"
          : "border-border hover:border-primary/50"
      )}
    >
      <span aria-hidden className={cn("absolute right-4 top-6 grid size-4 place-items-center rounded-full border",isSelected ? "border-primary bg-primary" : "border-slate-300 bg-white")}>
        {isSelected && <span className="size-1.5 rounded-full bg-white"/>}
      </span>
      {isPopular && (
        <span className="absolute left-1/2 top-0 inline-flex w-max -translate-x-1/2 -translate-y-1/2 items-center whitespace-nowrap rounded-full bg-primary px-3 py-1 text-xs font-semibold leading-4 text-primary-foreground">
          Most Popular
        </span>
      )}
      <div className="mb-2 md:min-h-14">
        <h4 className="text-lg font-semibold text-foreground">{config.title}</h4>
        <p className="text-sm text-muted-foreground">{config.subtitle}</p>
      </div>
      <div className="mb-4">
        <div className="text-[21px] font-semibold tracking-tight text-foreground [overflow-wrap:anywhere]">
          <OfferPrice plan={planKey}/>
        </div>
        <div className="text-sm text-muted-foreground">
          per {billingCycle === "monthly" ? "month" : "year"}
        </div>
        {billingCycle === "annual" && savings > 0 && (
          <div className="text-xs text-green-600 font-medium mt-1">
            Save ₦{savings.toLocaleString("en-NG")} a year
          </div>
        )}
      </div>
      <ul className="space-y-2 text-[13px] leading-5">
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
