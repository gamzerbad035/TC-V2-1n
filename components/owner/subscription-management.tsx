"use client"

import type { Organization } from "@/lib/types"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Calendar, Mail, Phone, CheckCircle, XCircle, RefreshCw, Copy, CreditCard, Building2, ArrowUpCircle, Loader2 } from "lucide-react"
import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "@/hooks/use-toast"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { SUBSCRIPTION_PLANS, type SubscriptionPlan } from "@/lib/utils/subscription"

interface UpgradeOption {
  code: string
  name: string
  tier: string
  price: number
  proratedPrice: number
  durationMonths: number
  isCurrentPlan: boolean
  isUpgrade: boolean
  isDowngrade: boolean
  recommended: boolean
}

interface SubscriptionManagementProps {
  organizations: Organization[]
  type: "pending_payment" | "active" | "inactive"
}

export function SubscriptionManagement({ organizations, type }: SubscriptionManagementProps) {
  const [loading, setLoading] = useState<string | null>(null)
  const [showActivateDialog, setShowActivateDialog] = useState(false)
  const [showDeactivateDialog, setShowDeactivateDialog] = useState(false)
  const [showUpgradeDialog, setShowUpgradeDialog] = useState(false)
  const [selectedOrg, setSelectedOrg] = useState<Organization | null>(null)
  const [paymentReference, setPaymentReference] = useState("")
  const [deactivateReason, setDeactivateReason] = useState("")
  const [copiedId, setCopiedId] = useState<string | null>(null)
  
  // Upgrade state
  const [upgradeOptions, setUpgradeOptions] = useState<UpgradeOption[]>([])
  const [selectedPlan, setSelectedPlan] = useState<string>("")
  const [paymentMethod, setPaymentMethod] = useState("bank_transfer")
  const [upgradeNotes, setUpgradeNotes] = useState("")
  const [extendFromCurrent, setExtendFromCurrent] = useState(true)
  const [loadingOptions, setLoadingOptions] = useState(false)
  
  const router = useRouter()

  const copyCooperativeId = (coopId: string, orgId: string) => {
    navigator.clipboard.writeText(coopId)
    setCopiedId(orgId)
    setTimeout(() => setCopiedId(null), 2000)
  }

  const handleActivateClick = (org: Organization) => {
    setSelectedOrg(org)
    setPaymentReference("")
    setShowActivateDialog(true)
  }

  const handleDeactivateClick = (org: Organization) => {
    setSelectedOrg(org)
    setDeactivateReason("")
    setShowDeactivateDialog(true)
  }

  const handleUpgradeClick = async (org: Organization) => {
    setSelectedOrg(org)
    setSelectedPlan("")
    setPaymentReference("")
    setUpgradeNotes("")
    setExtendFromCurrent(true)
    setShowUpgradeDialog(true)
    setLoadingOptions(true)

    try {
      const response = await fetch(`/api/super_admin/subscriptions/upgrade?organizationId=${org.id}`)
      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || "Failed to load upgrade options")
      }

      setUpgradeOptions(data.upgradeOptions || [])
    } catch (error) {
      console.error("Load options error:", error)
      toast({
        title: "Error",
        description: "Failed to load subscription options",
        variant: "destructive",
      })
      // Fallback to static options
      setUpgradeOptions(Object.entries(SUBSCRIPTION_PLANS).map(([code, plan]) => ({
        code,
        name: plan.name,
        tier: plan.tier,
        price: plan.priceNaira,
        proratedPrice: plan.priceNaira,
        durationMonths: plan.durationMonths,
        isCurrentPlan: code === org.subscription_plan,
        isUpgrade: false,
        isDowngrade: false,
        recommended: code === "standard_annual",
      })))
    } finally {
      setLoadingOptions(false)
    }
  }

  const handleUpgradeConfirm = async () => {
    if (!selectedOrg || !selectedPlan) {
      toast({
        title: "Error",
        description: "Please select a subscription plan",
        variant: "destructive",
      })
      return
    }

    setLoading(selectedOrg.id)
    try {
      const response = await fetch("/api/super_admin/subscriptions/upgrade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId: selectedOrg.id,
          newPlan: selectedPlan,
          paymentReference,
          paymentMethod,
          notes: upgradeNotes,
          extendFromCurrent,
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || "Failed to upgrade subscription")
      }

      toast({
        title: "Success",
        description: `Subscription ${data.details?.changeType || "updated"} successfully!`,
      })
      setShowUpgradeDialog(false)
      setSelectedOrg(null)
      router.refresh()
    } catch (error) {
      console.error("Upgrade error:", error)
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to upgrade subscription",
        variant: "destructive",
      })
    } finally {
      setLoading(null)
    }
  }

  const handleActivateConfirm = async () => {
    if (!selectedOrg) return

    setLoading(selectedOrg.id)

    try {
      // Get the subscription plan details
      const planDetails = SUBSCRIPTION_PLANS[selectedOrg.subscription_plan as keyof typeof SUBSCRIPTION_PLANS] || SUBSCRIPTION_PLANS.standard_annual
      
      const response = await fetch("/api/super_admin/subscriptions/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId: selectedOrg.id,
          paymentReference,
          planMonths: planDetails.durationMonths,
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || "Failed to activate subscription")
      }

      toast({
        title: "Subscription Activated",
        description: data.message,
      })

      setShowActivateDialog(false)
      setSelectedOrg(null)
      setPaymentReference("")
      router.refresh()
    } catch (error) {
      console.error("Error activating subscription:", error)
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to activate subscription",
        variant: "destructive",
      })
    } finally {
      setLoading(null)
    }
  }

  const handleDeactivateConfirm = async () => {
    if (!selectedOrg) return

    setLoading(selectedOrg.id)

    try {
      const response = await fetch("/api/super_admin/subscriptions/deactivate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId: selectedOrg.id,
          reason: deactivateReason,
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || "Failed to deactivate subscription")
      }

      toast({
        title: "Subscription Deactivated",
        description: data.message,
      })

      setShowDeactivateDialog(false)
      setSelectedOrg(null)
      setDeactivateReason("")
      router.refresh()
    } catch (error) {
      console.error("Error deactivating subscription:", error)
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to deactivate subscription",
        variant: "destructive",
      })
    } finally {
      setLoading(null)
    }
  }

  if (organizations.length === 0) {
    return (
      <div className="text-center py-12">
        <Building2 className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
        <p className="text-sm text-muted-foreground">
          {type === "pending_payment"
            ? "No cooperatives awaiting payment"
            : type === "active"
              ? "No active subscriptions"
              : "No expired or inactive subscriptions"}
        </p>
      </div>
    )
  }

  return (
    <>
      <div className="space-y-4">
        {organizations.map((org) => {
          const isExpired = org.subscription_end_date && new Date(org.subscription_end_date) < new Date()

          return (
            <div key={org.id} className="rounded-lg border border-border p-4 hover:border-primary/50 transition-colors">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3 mb-2 flex-wrap">
                    <h3 className="text-lg font-semibold text-foreground">{org.name}</h3>
                    <Badge
                      variant={
                        org.subscription_status === "active"
                          ? "default"
                          : org.subscription_status === "pending_payment"
                            ? "secondary"
                            : "destructive"
                      }
                      className={
                        org.subscription_status === "active"
                          ? "bg-green-600"
                          : org.subscription_status === "pending_payment"
                            ? "bg-yellow-600"
                            : ""
                      }
                    >
                      {org.subscription_status?.replace("_", " ").toUpperCase()}
                    </Badge>
                    {isExpired && org.subscription_status === "active" && <Badge variant="destructive">EXPIRED</Badge>}
                  </div>

                  <div className="flex items-center gap-2 mb-3">
                    <span className="text-sm text-muted-foreground">Cooperative ID:</span>
                    <code className="font-mono font-bold text-sm bg-muted px-2 py-0.5 rounded">
                      {org.cooperative_id}
                    </code>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 px-2"
                      onClick={() => copyCooperativeId(org.cooperative_id || "", org.id)}
                    >
                      <Copy className="h-3 w-3" />
                      {copiedId === org.id && <span className="ml-1 text-xs text-green-600">Copied!</span>}
                    </Button>
                  </div>

                  <div className="flex flex-wrap gap-4 text-sm text-muted-foreground mb-3">
                    {org.email && (
                      <div className="flex items-center gap-1">
                        <Mail className="h-4 w-4" />
                        <span className="truncate max-w-[200px]">{org.email}</span>
                      </div>
                    )}
                    {org.phone && (
                      <div className="flex items-center gap-1">
                        <Phone className="h-4 w-4" />
                        {org.phone}
                      </div>
                    )}
                  </div>

                  {/* Subscription Details - Accurate pricing */}
                  <div className="rounded-md bg-muted/50 p-3 space-y-2">
                    <div className="flex flex-wrap gap-4 text-sm">
                      <div className="flex items-center gap-2">
                        <CreditCard className="h-4 w-4 text-primary" />
                        <span className="text-muted-foreground">Plan:</span>
                        <span className="font-semibold">{SUBSCRIPTION_PLANS[org.subscription_plan as keyof typeof SUBSCRIPTION_PLANS]?.name || "Unknown Plan"}</span>
                        <span className="text-xs text-green-600 font-medium">₦{SUBSCRIPTION_PLANS[org.subscription_plan as keyof typeof SUBSCRIPTION_PLANS]?.priceNaira.toLocaleString() || "N/A"}</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
                      <div className="flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        Registered: <span className="font-medium">{new Date(org.created_at).toLocaleDateString()}</span>
                      </div>
                      {org.subscription_start_date && (
                        <div>
                          Started:{" "}
                          <span className="font-medium">
                            {new Date(org.subscription_start_date).toLocaleDateString()}
                          </span>
                        </div>
                      )}
                      {org.subscription_end_date && (
                        <div className={isExpired ? "text-red-500" : ""}>
                          Expires:{" "}
                          <span className="font-medium">
                            {new Date(org.subscription_end_date).toLocaleDateString()}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  {/* Upgrade Button - Always visible */}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleUpgradeClick(org)}
                    disabled={loading === org.id}
                    className="text-blue-600 border-blue-300 hover:bg-blue-50"
                  >
                    <ArrowUpCircle className="h-4 w-4 mr-1" />
                    Change Plan
                  </Button>

                  {(type === "pending_payment" || type === "inactive") && (
                    <Button
                      variant="default"
                      size="sm"
                      onClick={() => handleActivateClick(org)}
                      disabled={loading === org.id}
                      className="bg-green-600 hover:bg-green-700 text-white"
                    >
                      <CheckCircle className="h-4 w-4 mr-1" />
                      {type === "inactive" ? "Reactivate" : "Activate"}
                    </Button>
                  )}

                  {type === "active" && (
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => handleDeactivateClick(org)}
                      disabled={loading === org.id}
                    >
                      <XCircle className="h-4 w-4 mr-1" />
                      Deactivate
                    </Button>
                  )}
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* Activate Dialog - Fixed pricing */}
      <Dialog open={showActivateDialog} onOpenChange={setShowActivateDialog}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CheckCircle className="h-5 w-5 text-green-600" />
              Activate Subscription
            </DialogTitle>
            <DialogDescription>
              Confirm payment received and activate the subscription for {selectedOrg?.name}.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="rounded-lg border bg-muted/50 p-4 space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Cooperative:</span>
                <span className="font-medium">{selectedOrg?.name}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Cooperative ID:</span>
                <code className="font-mono font-medium">{selectedOrg?.cooperative_id}</code>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Selected Plan:</span>
                <span className="font-medium">{SUBSCRIPTION_PLANS[selectedOrg?.subscription_plan as keyof typeof SUBSCRIPTION_PLANS]?.name || "Unknown"}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Price:</span>
                <span className="font-bold text-green-600">₦{SUBSCRIPTION_PLANS[selectedOrg?.subscription_plan as keyof typeof SUBSCRIPTION_PLANS]?.priceNaira.toLocaleString() || "N/A"}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Duration:</span>
                <span className="font-medium">{SUBSCRIPTION_PLANS[selectedOrg?.subscription_plan as keyof typeof SUBSCRIPTION_PLANS]?.durationMonths} month{SUBSCRIPTION_PLANS[selectedOrg?.subscription_plan as keyof typeof SUBSCRIPTION_PLANS]?.durationMonths !== 1 ? 's' : ''}</span>
              </div>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="reference">Payment Reference (Optional)</Label>
              <Input
                id="reference"
                placeholder="e.g., Bank transfer reference"
                value={paymentReference}
                onChange={(e) => setPaymentReference(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">Enter the payment reference for record keeping</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowActivateDialog(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleActivateConfirm}
              disabled={loading === selectedOrg?.id}
              className="bg-green-600 hover:bg-green-700"
            >
              {loading === selectedOrg?.id ? (
                <>
                  <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                  Activating...
                </>
              ) : (
                <>
                  <CheckCircle className="h-4 w-4 mr-2" />
                  Confirm & Activate
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Deactivate Dialog */}
      <Dialog open={showDeactivateDialog} onOpenChange={setShowDeactivateDialog}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <XCircle className="h-5 w-5" />
              Deactivate Subscription
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to deactivate {selectedOrg?.name}? They will lose access to the platform.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-4 space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Cooperative:</span>
                <span className="font-medium">{selectedOrg?.name}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Cooperative ID:</span>
                <code className="font-mono font-medium">{selectedOrg?.cooperative_id}</code>
              </div>
              {selectedOrg?.subscription_end_date && (
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Current Expiry:</span>
                  <span className="font-medium">
                    {new Date(selectedOrg.subscription_end_date).toLocaleDateString()}
                  </span>
                </div>
              )}
            </div>

            <div className="grid gap-2">
              <Label htmlFor="reason">Reason for Deactivation (Optional)</Label>
              <Textarea
                id="reason"
                placeholder="e.g., Non-payment, Violation of terms, etc."
                value={deactivateReason}
                onChange={(e) => setDeactivateReason(e.target.value)}
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDeactivateDialog(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDeactivateConfirm} disabled={loading === selectedOrg?.id}>
              {loading === selectedOrg?.id ? (
                <>
                  <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                  Deactivating...
                </>
              ) : (
                <>
                  <XCircle className="h-4 w-4 mr-2" />
                  Confirm Deactivation
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Upgrade/Change Subscription Dialog */}
      <Dialog open={showUpgradeDialog} onOpenChange={setShowUpgradeDialog}>
        <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-blue-600">
              <ArrowUpCircle className="h-5 w-5" />
              Manage Subscription
            </DialogTitle>
            <DialogDescription>
              Change or upgrade the subscription plan for {selectedOrg?.name}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            {/* Current Plan Info */}
            <div className="rounded-lg border bg-blue-50 p-4 space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Cooperative:</span>
                <span className="font-semibold">{selectedOrg?.name}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Current Plan:</span>
                <span className="font-semibold">
                  {SUBSCRIPTION_PLANS[selectedOrg?.subscription_plan as SubscriptionPlan]?.name || "Unknown"}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Status:</span>
                <Badge variant={selectedOrg?.subscription_status === "active" ? "default" : "secondary"}>
                  {selectedOrg?.subscription_status}
                </Badge>
              </div>
              {selectedOrg?.subscription_end_date && (
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Expires:</span>
                  <span className={new Date(selectedOrg.subscription_end_date) < new Date() ? "text-red-600 font-semibold" : ""}>
                    {new Date(selectedOrg.subscription_end_date).toLocaleDateString()}
                  </span>
                </div>
              )}
            </div>

            {/* Plan Selection */}
            <div className="space-y-2">
              <Label>Select New Plan</Label>
              {loadingOptions ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
                  <span className="ml-2 text-muted-foreground">Loading options...</span>
                </div>
              ) : (
                <Select value={selectedPlan} onValueChange={setSelectedPlan}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choose a subscription plan" />
                  </SelectTrigger>
                  <SelectContent>
                    {upgradeOptions.map((option) => (
                      <SelectItem 
                        key={option.code} 
                        value={option.code}
                        disabled={option.isCurrentPlan}
                      >
                        <div className="flex items-center gap-2">
                          <span>{option.name}</span>
                          <span className="text-green-600 font-semibold">
                            ₦{option.price.toLocaleString()}
                          </span>
                          {option.isCurrentPlan && (
                            <Badge variant="outline" className="text-xs">Current</Badge>
                          )}
                          {option.isUpgrade && (
                            <Badge className="bg-green-500 text-xs">Upgrade</Badge>
                          )}
                          {option.isDowngrade && (
                            <Badge variant="secondary" className="text-xs">Downgrade</Badge>
                          )}
                          {option.recommended && (
                            <Badge className="bg-blue-500 text-xs">Recommended</Badge>
                          )}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>

            {/* Selected Plan Details */}
            {selectedPlan && upgradeOptions.find(opt => opt.code === selectedPlan) && (
              <div className="rounded-lg border bg-green-50 p-4 space-y-2">
                <h4 className="font-semibold text-green-800">New Plan Details</h4>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <span className="text-muted-foreground">Plan:</span>
                    <span className="ml-2 font-medium">{upgradeOptions.find(opt => opt.code === selectedPlan)?.name}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Price:</span>
                    <span className="ml-2 font-bold text-green-600">
                      ₦{upgradeOptions.find(opt => opt.code === selectedPlan)?.price.toLocaleString()}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Duration:</span>
                    <span className="ml-2 font-medium">
                      {upgradeOptions.find(opt => opt.code === selectedPlan)?.durationMonths} month(s)
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Tier:</span>
                    <span className="ml-2 font-medium capitalize">{upgradeOptions.find(opt => opt.code === selectedPlan)?.tier}</span>
                  </div>
                </div>
              </div>
            )}

            {/* Extension Option */}
            <div className="flex items-center gap-3 rounded-lg border p-3">
              <input
                type="checkbox"
                id="extendFromCurrentSub"
                checked={extendFromCurrent}
                onChange={(e) => setExtendFromCurrent(e.target.checked)}
                className="h-4 w-4 rounded border-gray-300"
              />
              <Label htmlFor="extendFromCurrentSub" className="text-sm cursor-pointer">
                Extend from current expiry date (add to existing subscription)
              </Label>
            </div>

            {/* Payment Details */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="paymentMethodSub">Payment Method</Label>
                <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
                    <SelectItem value="cash">Cash</SelectItem>
                    <SelectItem value="card">Card Payment</SelectItem>
                    <SelectItem value="online">Online Payment</SelectItem>
                    <SelectItem value="complimentary">Complimentary</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="paymentReferenceSub">Payment Reference</Label>
                <Input
                  id="paymentReferenceSub"
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                  placeholder="Transaction reference"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="upgradeNotesSub">Notes (optional)</Label>
              <Textarea
                id="upgradeNotesSub"
                value={upgradeNotes}
                onChange={(e) => setUpgradeNotes(e.target.value)}
                placeholder="Additional notes about this subscription change"
                rows={2}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowUpgradeDialog(false)}>
              Cancel
            </Button>
            <Button 
              onClick={handleUpgradeConfirm}
              disabled={loading === selectedOrg?.id || !selectedPlan}
              className="bg-blue-600 hover:bg-blue-700"
            >
              {loading === selectedOrg?.id ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  <CheckCircle className="h-4 w-4 mr-2" />
                  Confirm Change
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
