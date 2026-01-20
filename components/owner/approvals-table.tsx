"use client"

import type { Organization } from "@/lib/types"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Calendar, Mail, Phone, Check, X, Loader2 } from "lucide-react"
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
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { toast } from "@/hooks/use-toast"

interface ApprovalsTableProps {
  organizations: Organization[]
  status: "pending" | "processed"
}

export function ApprovalsTable({ organizations, status }: ApprovalsTableProps) {
  const [isApproving, setIsApproving] = useState<string | null>(null)
  const [isRejecting, setIsRejecting] = useState(false)
  const [showRejectDialog, setShowRejectDialog] = useState(false)
  const [rejectReason, setRejectReason] = useState("")
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(null)
  const [localOrgs, setLocalOrgs] = useState(organizations)
  const router = useRouter()

  const handleApprove = async (orgId: string) => {
    setIsApproving(orgId)

    try {
      const response = await fetch("/api/super_admin/approvals/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgId }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || "Failed to approve")
      }

      toast({
        title: "Cooperative Approved Successfully",
        description: data.message || "Login credentials have been sent to the cooperative admin email.",
      })

      // Remove from local state immediately
      setLocalOrgs((prev) => prev.filter((org) => org.id !== orgId))
      router.refresh()
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to approve cooperative",
        variant: "destructive",
      })
    } finally {
      setIsApproving(null)
    }
  }

  const handleRejectClick = (orgId: string) => {
    setSelectedOrgId(orgId)
    setShowRejectDialog(true)
  }

  const handleRejectConfirm = async () => {
    if (!selectedOrgId || !rejectReason.trim()) return

    setIsRejecting(true)

    try {
      const response = await fetch("/api/super_admin/approvals/reject", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgId: selectedOrgId, reason: rejectReason }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || "Failed to reject")
      }

      toast({
        title: "Rejected",
        description: "Cooperative registration has been rejected",
      })

      // Remove from local state immediately
      setLocalOrgs((prev) => prev.filter((org) => org.id !== selectedOrgId))

      setShowRejectDialog(false)
      setRejectReason("")
      setSelectedOrgId(null)
      router.refresh()
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to reject cooperative",
        variant: "destructive",
      })
    } finally {
      setIsRejecting(false)
    }
  }

  if (localOrgs.length === 0) {
    return (
      <p className="text-center text-sm text-muted-foreground py-8">
        {status === "pending" ? "No pending approvals" : "No recently processed cooperatives"}
      </p>
    )
  }

  return (
    <>
      <div className="space-y-4">
        {localOrgs.map((org) => (
          <div key={org.id} className="rounded-lg border border-border p-4 hover:border-primary/50">
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1">
                <div className="flex items-center gap-3 mb-2">
                  <h3 className="text-lg font-semibold text-foreground">{org.name}</h3>
                  <Badge
                    variant={
                      org.status === "approved"
                        ? "default"
                        : org.status === "rejected"
                          ? "destructive"
                          : org.status === "pending"
                            ? "secondary"
                            : "outline"
                    }
                  >
                    {org.status}
                  </Badge>
                  {org.subscription_status && org.subscription_status !== org.status && (
                    <Badge variant="outline">{org.subscription_status.replace("_", " ")}</Badge>
                  )}
                </div>

                <p className="text-sm font-mono text-muted-foreground mb-2">ID: {org.cooperative_id || org.slug}</p>

                <div className="flex flex-wrap gap-4 text-sm text-muted-foreground mb-3">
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

                <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                  <div className="flex items-center gap-1">
                    <Calendar className="h-3 w-3" />
                    <span>
                      Plan:{" "}
                      <span className="font-medium">
                        {org.subscription_plan?.replace("_", " ").toUpperCase() || "N/A"}
                      </span>
                    </span>
                  </div>
                  <div>
                    Registered: <span className="font-medium">{new Date(org.created_at).toLocaleDateString()}</span>
                  </div>
                  {org.rejection_reason && (
                    <div className="w-full text-destructive mt-1">Rejection reason: {org.rejection_reason}</div>
                  )}
                </div>
              </div>

              {status === "pending" && (
                <div className="flex gap-2">
                  <Button
                    variant="default"
                    size="sm"
                    onClick={() => handleApprove(org.id)}
                    disabled={isApproving === org.id}
                  >
                    {isApproving === org.id ? (
                      <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                    ) : (
                      <Check className="h-4 w-4 mr-1" />
                    )}
                    Approve
                  </Button>
                  <Button variant="destructive" size="sm" onClick={() => handleRejectClick(org.id)}>
                    <X className="h-4 w-4 mr-1" />
                    Reject
                  </Button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      <Dialog open={showRejectDialog} onOpenChange={setShowRejectDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Cooperative Registration</DialogTitle>
            <DialogDescription>Please provide a reason for rejecting this cooperative registration.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="reason">Rejection Reason</Label>
              <Textarea
                id="reason"
                placeholder="e.g., Incomplete documentation, does not meet requirements..."
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                rows={4}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowRejectDialog(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleRejectConfirm} disabled={!rejectReason.trim() || isRejecting}>
              {isRejecting && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}
              Reject Cooperative
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
