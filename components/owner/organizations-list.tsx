"use client"

import type { Organization } from "@/lib/types"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Calendar, Mail, Phone, Pause, Play, Ban, Copy, Users, Briefcase, Trash2, ArrowUpCircle, AlertTriangle, CheckCircle, Loader2 } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { useState } from "react"
import { useRouter } from "next/navigation"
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
import { Alert, AlertDescription } from "@/components/ui/alert"
import { SUBSCRIPTION_PLANS, type SubscriptionPlan } from "@/lib/utils/subscription"
import { toast } from "sonner"

interface OrganizationsListProps {
  organizations: Organization[]
}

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

export function OrganizationsList({ organizations }: OrganizationsListProps) {
  const [loading, setLoading] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [copiedType, setCopiedType] = useState<string | null>(null)
  
  // Delete dialog state
  const [showDeleteDialog, setShowDeleteDialog] = useState(false)
  const [deleteOrg, setDeleteOrg] = useState<Organization | null>(null)
  const [deleteConfirmName, setDeleteConfirmName] = useState("")
  const [deleteReason, setDeleteReason] = useState("")
  const [deleting, setDeleting] = useState(false)
  
  // Upgrade dialog state
  const [showUpgradeDialog, setShowUpgradeDialog] = useState(false)
  const [upgradeOrg, setUpgradeOrg] = useState<Organization | null>(null)
  const [upgradeOptions, setUpgradeOptions] = useState<UpgradeOption[]>([])
  const [selectedPlan, setSelectedPlan] = useState<string>("")
  const [paymentReference, setPaymentReference] = useState("")
  const [paymentMethod, setPaymentMethod] = useState("bank_transfer")
  const [upgradeNotes, setUpgradeNotes] = useState("")
  const [extendFromCurrent, setExtendFromCurrent] = useState(true)
  const [upgrading, setUpgrading] = useState(false)
  const [loadingOptions, setLoadingOptions] = useState(false)
  
  const router = useRouter()

  const copyLink = (cooperativeId: string, orgId: string, type: "member" | "staff" | "id") => {
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://trustcoopapp.com"
    let textToCopy = ""

    if (type === "member") {
      textToCopy = `${siteUrl}/member/login`
    } else if (type === "staff") {
      textToCopy = `${siteUrl}/staff/login`
    } else {
      textToCopy = cooperativeId
    }

    navigator.clipboard.writeText(textToCopy)
    setCopiedId(orgId)
    setCopiedType(type)
    setTimeout(() => {
      setCopiedId(null)
      setCopiedType(null)
    }, 2000)
  }

  // Handle delete cooperative
  const handleDeleteClick = (org: Organization) => {
    setDeleteOrg(org)
    setDeleteConfirmName("")
    setDeleteReason("")
    setShowDeleteDialog(true)
  }

  const handleDeleteConfirm = async () => {
    if (!deleteOrg || deleteConfirmName !== deleteOrg.name) {
      toast.error("Please type the cooperative name exactly to confirm deletion")
      return
    }

    setDeleting(true)
    try {
      const response = await fetch("/api/super_admin/organizations/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId: deleteOrg.id,
          confirmName: deleteConfirmName,
          reason: deleteReason,
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || "Failed to delete cooperative")
      }

      toast.success(data.message)
      setShowDeleteDialog(false)
      setDeleteOrg(null)
      router.refresh()
    } catch (error) {
      console.error("Delete error:", error)
      toast.error(error instanceof Error ? error.message : "Failed to delete cooperative")
    } finally {
      setDeleting(false)
    }
  }

  // Handle upgrade subscription
  const handleUpgradeClick = async (org: Organization) => {
    setUpgradeOrg(org)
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
      toast.error("Failed to load subscription options")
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
    if (!upgradeOrg || !selectedPlan) {
      toast.error("Please select a subscription plan")
      return
    }

    setUpgrading(true)
    try {
      const response = await fetch("/api/super_admin/subscriptions/upgrade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId: upgradeOrg.id,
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

      toast.success(`Subscription ${data.details?.changeType || "updated"} successfully!`)
      setShowUpgradeDialog(false)
      setUpgradeOrg(null)
      router.refresh()
    } catch (error) {
      console.error("Upgrade error:", error)
      toast.error(error instanceof Error ? error.message : "Failed to upgrade subscription")
    } finally {
      setUpgrading(false)
    }
  }

  const handlePause = async (orgId: string, currentStatus: string) => {
    if (!confirm(`Are you sure you want to ${currentStatus === "paused" ? "resume" : "pause"} this cooperative?`)) {
      return
    }

    setLoading(orgId)
    const supabase = createClient()

    try {
      const newStatus = currentStatus === "paused" ? "active" : "paused"
      const { error } = await supabase
        .from("organizations")
        .update({
          status: newStatus,
        })
        .eq("id", orgId)

      if (error) throw error

      router.refresh()
    } catch (error) {
      console.error("Error updating organization:", error)
      alert("Failed to update organization status")
    } finally {
      setLoading(null)
    }
  }

  const handleSuspend = async (orgId: string, currentStatus: string) => {
    if (currentStatus === "suspended") {
      if (!confirm("Are you sure you want to reactivate this cooperative?")) return
    } else {
      if (!confirm("Are you sure you want to suspend this cooperative? This is a serious action.")) return
    }

    setLoading(orgId)
    const supabase = createClient()

    try {
      const newStatus = currentStatus === "suspended" ? "active" : "suspended"
      const { error } = await supabase
        .from("organizations")
        .update({
          status: newStatus,
        })
        .eq("id", orgId)

      if (error) throw error

      router.refresh()
    } catch (error) {
      console.error("Error updating organization:", error)
      alert("Failed to update organization status")
    } finally {
      setLoading(null)
    }
  }

  if (organizations.length === 0) {
    return <p className="text-center text-sm text-muted-foreground">No organizations registered yet</p>
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://trustcoopapp.com"

  const selectedPlanDetails = upgradeOptions.find(opt => opt.code === selectedPlan)

  return (
    <>
    <div className="space-y-4">
      {organizations.map((org) => {
        const memberLoginUrl = `${siteUrl}/member/login`
        const staffLoginUrl = `${siteUrl}/staff/login`

        return (
          <div key={org.id} className="rounded-lg border border-border p-4 hover:border-primary/50">
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <div className="flex items-center gap-3">
                  <h3 className="text-lg font-semibold text-foreground">{org.name}</h3>
                  <Badge
                    variant={
                      org.status === "active" ? "default" : org.status === "rejected" ? "destructive" : "secondary"
                    }
                  >
                    {org.status}
                  </Badge>
                  <Badge variant="outline">{org.subscription_status || "pending"}</Badge>
                </div>

                <div className="mt-2 flex items-center gap-2">
                  <span className="text-sm text-muted-foreground">Cooperative ID:</span>
                  <code className="rounded bg-primary/10 px-2 py-1 text-sm font-bold text-primary">
                    {org.cooperative_id}
                  </code>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => copyLink(org.cooperative_id, org.id, "id")}
                    className="h-7 px-2"
                  >
                    <Copy className="h-3 w-3 mr-1" />
                    {copiedId === org.id && copiedType === "id" ? "Copied!" : "Copy ID"}
                  </Button>
                </div>

                <div className="mt-3 space-y-2">
                  <p className="text-xs font-medium text-muted-foreground">Portal Access Links:</p>

                  <div className="flex items-center gap-2 rounded-md bg-blue-50 dark:bg-blue-950/30 p-2">
                    <Users className="h-4 w-4 text-blue-600" />
                    <span className="text-xs text-blue-700 dark:text-blue-400">Member Login:</span>
                    <code className="flex-1 text-xs text-muted-foreground">{memberLoginUrl}</code>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => copyLink(org.cooperative_id, org.id, "member")}
                      className="h-6 px-2 text-xs"
                    >
                      <Copy className="h-3 w-3 mr-1" />
                      {copiedId === org.id && copiedType === "member" ? "Copied!" : "Copy"}
                    </Button>
                  </div>

                  <div className="flex items-center gap-2 rounded-md bg-purple-50 dark:bg-purple-950/30 p-2">
                    <Briefcase className="h-4 w-4 text-purple-600" />
                    <span className="text-xs text-purple-700 dark:text-purple-400">Staff Login:</span>
                    <code className="flex-1 text-xs text-muted-foreground">{staffLoginUrl}</code>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => copyLink(org.cooperative_id, org.id, "staff")}
                      className="h-6 px-2 text-xs"
                    >
                      <Copy className="h-3 w-3 mr-1" />
                      {copiedId === org.id && copiedType === "staff" ? "Copied!" : "Copy"}
                    </Button>
                  </div>

                  <p className="text-xs text-muted-foreground italic">
                    Members and staff use the Cooperative ID <strong>{org.cooperative_id}</strong> to identify their
                    organization during login.
                  </p>
                </div>

                <div className="mt-3 flex flex-wrap gap-4 text-sm text-muted-foreground">
                  {org.email && (
                    <div className="flex items-center gap-1">
                      <Mail className="h-4 w-4" />
                      {org.email}
                    </div>
                  )}
                  {org.phone && (
                    <div className="flex items-center gap-1">
                      <Phone className="h-4 w-4" />
                      {org.phone}
                    </div>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap gap-3 text-xs text-muted-foreground">
                  <div className="flex items-center gap-1">
                    <Calendar className="h-3 w-3" />
                    <span>
                      Plan:{" "}
                      <span className="font-medium">
                        {org.subscription_plan?.replace("_", " ").toUpperCase() || "ANNUAL"}
                      </span>
                    </span>
                  </div>
                  {org.subscription_end_date && (
                    <div>
                      Expires:{" "}
                      <span className="font-medium">{new Date(org.subscription_end_date).toLocaleDateString()}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex gap-2">
                  {/* Upgrade Button - Always visible */}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleUpgradeClick(org)}
                    disabled={loading === org.id}
                    className="text-blue-600 border-blue-300 hover:bg-blue-50"
                  >
                    <ArrowUpCircle className="h-4 w-4 mr-1" />
                    Upgrade
                  </Button>

                  {org.status === "active" && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handlePause(org.id, org.status)}
                      disabled={loading === org.id}
                    >
                      <Pause className="h-4 w-4 mr-1" />
                      Pause
                    </Button>
                  )}
                  {org.status === "paused" && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handlePause(org.id, org.status)}
                      disabled={loading === org.id}
                    >
                      <Play className="h-4 w-4 mr-1" />
                      Resume
                    </Button>
                  )}
                </div>

                <div className="flex gap-2">
                  {(org.status === "active" || org.status === "paused") && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleSuspend(org.id, org.status)}
                      disabled={loading === org.id}
                      className="text-orange-600 border-orange-300 hover:bg-orange-50"
                    >
                      <Ban className="h-4 w-4 mr-1" />
                      Suspend
                    </Button>
                  )}
                  {org.status === "suspended" && (
                    <Button
                      variant="default"
                      size="sm"
                      onClick={() => handleSuspend(org.id, org.status)}
                      disabled={loading === org.id}
                    >
                      Reactivate
                    </Button>
                  )}

                  {/* Delete Button */}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleDeleteClick(org)}
                    disabled={loading === org.id}
                    className="text-red-600 border-red-300 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4 mr-1" />
                    Delete
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )
      })}
    </div>

    {/* Delete Confirmation Dialog */}
    <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-red-600">
            <AlertTriangle className="h-5 w-5" />
            Delete Cooperative Permanently
          </DialogTitle>
          <DialogDescription>
            This action cannot be undone. All data associated with this cooperative will be permanently deleted.
          </DialogDescription>
        </DialogHeader>
        
        <div className="space-y-4 py-4">
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>
              <strong>Warning:</strong> This will permanently delete:
              <ul className="list-disc list-inside mt-2 text-sm">
                <li>All member accounts and data</li>
                <li>All staff accounts</li>
                <li>All savings programs and contributions</li>
                <li>All loans and repayment history</li>
                <li>All transactions and wallet data</li>
                <li>All organizational settings</li>
              </ul>
            </AlertDescription>
          </Alert>

          <div className="rounded-lg border bg-muted/50 p-4 space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Cooperative:</span>
              <span className="font-bold text-red-600">{deleteOrg?.name}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Cooperative ID:</span>
              <code className="font-mono">{deleteOrg?.cooperative_id}</code>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="confirmName" className="text-red-600">
              Type "{deleteOrg?.name}" to confirm deletion
            </Label>
            <Input
              id="confirmName"
              value={deleteConfirmName}
              onChange={(e) => setDeleteConfirmName(e.target.value)}
              placeholder="Type cooperative name here"
              className="border-red-200 focus:border-red-500"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="deleteReason">Reason for deletion (optional)</Label>
            <Textarea
              id="deleteReason"
              value={deleteReason}
              onChange={(e) => setDeleteReason(e.target.value)}
              placeholder="e.g., Requested by cooperative, Violation of terms, etc."
              rows={2}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setShowDeleteDialog(false)}>
            Cancel
          </Button>
          <Button 
            variant="destructive" 
            onClick={handleDeleteConfirm}
            disabled={deleting || deleteConfirmName !== deleteOrg?.name}
          >
            {deleting ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Deleting...
              </>
            ) : (
              <>
                <Trash2 className="h-4 w-4 mr-2" />
                Delete Permanently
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
            Change or upgrade the subscription plan for {upgradeOrg?.name}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Current Plan Info */}
          <div className="rounded-lg border bg-blue-50 p-4 space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Cooperative:</span>
              <span className="font-semibold">{upgradeOrg?.name}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Current Plan:</span>
              <span className="font-semibold">
                {SUBSCRIPTION_PLANS[upgradeOrg?.subscription_plan as SubscriptionPlan]?.name || "Unknown"}
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Status:</span>
              <Badge variant={upgradeOrg?.subscription_status === "active" ? "default" : "secondary"}>
                {upgradeOrg?.subscription_status}
              </Badge>
            </div>
            {upgradeOrg?.subscription_end_date && (
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Expires:</span>
                <span className={new Date(upgradeOrg.subscription_end_date) < new Date() ? "text-red-600 font-semibold" : ""}>
                  {new Date(upgradeOrg.subscription_end_date).toLocaleDateString()}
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
          {selectedPlanDetails && (
            <div className="rounded-lg border bg-green-50 p-4 space-y-2">
              <h4 className="font-semibold text-green-800">New Plan Details</h4>
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div>
                  <span className="text-muted-foreground">Plan:</span>
                  <span className="ml-2 font-medium">{selectedPlanDetails.name}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Price:</span>
                  <span className="ml-2 font-bold text-green-600">
                    ₦{selectedPlanDetails.price.toLocaleString()}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground">Duration:</span>
                  <span className="ml-2 font-medium">
                    {selectedPlanDetails.durationMonths} month{selectedPlanDetails.durationMonths !== 1 ? "s" : ""}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground">Tier:</span>
                  <span className="ml-2 font-medium capitalize">{selectedPlanDetails.tier}</span>
                </div>
              </div>
            </div>
          )}

          {/* Extension Option */}
          <div className="flex items-center gap-3 rounded-lg border p-3">
            <input
              type="checkbox"
              id="extendFromCurrent"
              checked={extendFromCurrent}
              onChange={(e) => setExtendFromCurrent(e.target.checked)}
              className="h-4 w-4 rounded border-gray-300"
            />
            <Label htmlFor="extendFromCurrent" className="text-sm cursor-pointer">
              Extend from current expiry date (add to existing subscription)
            </Label>
          </div>

          {/* Payment Details */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="paymentMethod">Payment Method</Label>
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
              <Label htmlFor="paymentReference">Payment Reference</Label>
              <Input
                id="paymentReference"
                value={paymentReference}
                onChange={(e) => setPaymentReference(e.target.value)}
                placeholder="Transaction reference"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="upgradeNotes">Notes (optional)</Label>
            <Textarea
              id="upgradeNotes"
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
            disabled={upgrading || !selectedPlan}
            className="bg-blue-600 hover:bg-blue-700"
          >
            {upgrading ? (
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
