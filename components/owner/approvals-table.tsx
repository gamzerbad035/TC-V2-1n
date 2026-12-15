"use client";
import { cacType } from "@/lib/cac-registration";
import { CacReview } from "@/components/owner/cac-review";

import type { Organization } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Calendar, Mail, Phone, Check, X, Loader2 } from "lucide-react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { toast as notify } from "sonner";
const toast = (value: {
  title: string;
  description?: string;
  variant?: string;
}) =>
  value.variant === "destructive"
    ? notify.error(value.title, { description: value.description })
    : notify.success(value.title, { description: value.description });

interface ApprovalsTableProps {
  billingMode?: "test" | "live";
  organizations: Organization[];
  status: "pending" | "processed" | "unsubmitted";
  payments?: {
    organization_id: string;
    reference: string;
    status: string;
    mode: string;
    paid_at: string | null;
    amount_kobo: number;
  }[];
}

export function ApprovalsTable({
  organizations,
  status,
  payments = [],
  billingMode = "live",
}: ApprovalsTableProps) {
  const [emailBusy, setEmailBusy] = useState<string | null>(null);
  const [isApproving, setIsApproving] = useState<string | null>(null);
  const [isRejecting, setIsRejecting] = useState(false);
  const [showRejectDialog, setShowRejectDialog] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(null);
  const [localOrgs, setLocalOrgs] = useState(organizations);
  const [approvalOrgId, setApprovalOrgId] = useState<string | null>(null);
  const reviewingCac = cacType(
    localOrgs.find((org) => org.id === approvalOrgId)?.registration_type,
  );
  const [reviewNotes, setReviewNotes] = useState("");
  const router = useRouter();

  async function resendEmail(orgId: string) {
    if (emailBusy) return;
    setEmailBusy(orgId);
    try {
      const response = await fetch("/api/super_admin/approvals/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgId }),
      });
      const data = await response.json();
      if (!response.ok) throw Error(data.error || "Email could not be sent.");
      toast({ title: "Email sent", description: data.message });
    } catch (error) {
      toast({
        title: "Email unavailable",
        description: error instanceof Error ? error.message : "Please retry.",
        variant: "destructive",
      });
    } finally {
      setEmailBusy(null);
    }
  }
  const handleApprove = async (orgId: string) => {
    setIsApproving(orgId);

    try {
      const response = await fetch("/api/super_admin/approvals/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgId, reviewNotes }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to approve");
      }

      toast({
        title: "Cooperative Approved Successfully",
        description:
          data.message || "Background checks completed and access approved.",
      });

      setApprovalOrgId(null);
      setReviewNotes("");
      // Remove from local state immediately
      setLocalOrgs((prev) => prev.filter((org) => org.id !== orgId));
      router.refresh();
    } catch (error) {
      toast({
        title: "Error",
        description:
          error instanceof Error
            ? error.message
            : "Failed to approve cooperative",
        variant: "destructive",
      });
    } finally {
      setIsApproving(null);
    }
  };

  const handleRejectClick = (orgId: string) => {
    setSelectedOrgId(orgId);
    setShowRejectDialog(true);
  };

  const handleRejectConfirm = async () => {
    if (isRejecting || !selectedOrgId || rejectReason.trim().length < 10)
      return;

    setIsRejecting(true);

    try {
      const response = await fetch("/api/super_admin/approvals/reject", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgId: selectedOrgId, reason: rejectReason }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to reject");
      }

      toast({
        title: "Rejected",
        description: "Cooperative registration has been rejected",
      });

      // Remove from local state immediately
      setLocalOrgs((prev) => prev.filter((org) => org.id !== selectedOrgId));

      setShowRejectDialog(false);
      setRejectReason("");
      setSelectedOrgId(null);
      router.refresh();
    } catch (error) {
      toast({
        title: "Error",
        description:
          error instanceof Error
            ? error.message
            : "Failed to reject cooperative",
        variant: "destructive",
      });
    } finally {
      setIsRejecting(false);
    }
  };

  if (localOrgs.length === 0) {
    return (
      <p className="text-center text-sm text-muted-foreground py-8">
        {status === "pending"
          ? "No pending approvals"
          : "No recently processed cooperatives"}
      </p>
    );
  }

  return (
    <>
      <div className="space-y-4">
        {localOrgs.map((org) => (
          <div
            key={org.id}
            className="rounded-lg border border-border p-4 hover:border-primary/50"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1">
                <div className="flex items-center gap-3 mb-2">
                  <h3 className="text-lg font-semibold text-foreground">
                    {org.name}
                  </h3>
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
                  {org.subscription_status &&
                    org.subscription_status !== org.status && (
                      <Badge variant="outline">
                        {org.status === "pending"
                          ? org.subscription_plan === "trial"
                            ? "Awaiting background review"
                            : status !== "unsubmitted" &&
                                payments.some(
                                  (payment) =>
                                    payment.organization_id === org.id &&
                                    payment.mode === billingMode &&
                                    payment.status ===
                                      (billingMode === "test"
                                        ? "test"
                                        : "completed") &&
                                    payment.paid_at,
                                )
                              ? "Paid · awaiting review"
                              : "Awaiting verified payment"
                          : org.subscription_status.replaceAll("_", " ")}
                      </Badge>
                    )}
                </div>

                <div className="mb-3 rounded-lg bg-muted/40 p-3 text-sm">
                  {(() => {
                    const payment =
                      payments.find(
                        (p) =>
                          p.organization_id === org.id &&
                          p.mode === billingMode &&
                          p.status ===
                            (billingMode === "test" ? "test" : "completed") &&
                          p.paid_at,
                      ) || payments.find((p) => p.organization_id === org.id);
                    return org.subscription_plan === "trial" ? (
                      <p>Free trial · No payment required.</p>
                    ) : payment ? (
                      <>
                        <p className="font-medium">
                          {status !== "unsubmitted" &&
                          payment.mode === billingMode &&
                          payment.status ===
                            (billingMode === "test" ? "test" : "completed")
                            ? `Payment verified · ${payment.mode}`
                            : payment.mode === "test" && billingMode === "live"
                              ? "A test payment cannot confirm a live subscription."
                              : status === "unsubmitted" && payment.paid_at
                                ? "Payment requires verification for this plan."
                                : "Payment status: " +
                                  payment.status.replaceAll("_", " ")}
                        </p>
                        <p className="mt-1 break-all text-xs">
                          {payment.reference} ·{" "}
                          {new Intl.NumberFormat("en-NG", {
                            style: "currency",
                            currency: "NGN",
                          }).format(Number(payment.amount_kobo) / 100)}
                        </p>
                        {org.status === "rejected" &&
                          payment.status ===
                            (billingMode === "test" ? "test" : "completed") && (
                            <p className="mt-2 text-amber-700">
                              Payment retained for refund review. No automatic
                              refund has been issued.
                            </p>
                          )}
                      </>
                    ) : (
                      <p>
                        {status === "unsubmitted"
                          ? "Awaiting payment. Approval remains unavailable."
                          : "No verified registration payment on record."}
                      </p>
                    );
                  })()}
                </div>

                <CacReview organization={org} />
                <p className="text-sm font-mono text-muted-foreground mb-2">
                  ID: {org.cooperative_id || org.slug}
                </p>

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
                        {org.subscription_plan
                          ?.replace("_", " ")
                          .toUpperCase() || "N/A"}
                      </span>
                    </span>
                  </div>
                  <div>
                    Registered:{" "}
                    <span className="font-medium">
                      {new Date(org.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  {org.rejection_reason && (
                    <div className="w-full text-destructive mt-1">
                      Rejection reason: {org.rejection_reason}
                    </div>
                  )}
                </div>
              </div>

              {status !== "unsubmitted" && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!!emailBusy}
                  onClick={() => void resendEmail(org.id)}
                >
                  {emailBusy === org.id
                    ? "Sending…"
                    : org.status === "pending"
                      ? "Resend registration email"
                      : "Resend decision email"}
                </Button>
              )}
              {status === "pending" && (
                <div className="flex gap-2">
                  <Button
                    variant="default"
                    size="sm"
                    onClick={() => {
                      setApprovalOrgId(org.id);
                      setReviewNotes("");
                    }}
                    disabled={
                      isApproving === org.id ||
                      (org.subscription_plan !== "trial" &&
                        !payments.some(
                          (payment) =>
                            payment.organization_id === org.id &&
                            payment.mode === billingMode &&
                            payment.status ===
                              (billingMode === "test" ? "test" : "completed") &&
                            payment.paid_at,
                        ))
                    }
                  >
                    {isApproving === org.id ? (
                      <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                    ) : (
                      <Check className="h-4 w-4 mr-1" />
                    )}
                    Approve
                  </Button>
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => handleRejectClick(org.id)}
                  >
                    <X className="h-4 w-4 mr-1" />
                    Reject
                  </Button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      <Dialog
        open={Boolean(approvalOrgId)}
        onOpenChange={(open) => {
          if (!open && !isApproving) setApprovalOrgId(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Approve after background checks</DialogTitle>
            <DialogDescription>
              Confirm that the cooperative’s registration documents and
              background checks have been reviewed. Payment alone does not grant
              access. Approval starts the subscription term.
            </DialogDescription>
          </DialogHeader>
          {reviewingCac && (
            <p className="text-sm text-muted-foreground">
              Include the result of your CAC search and document comparison. If
              the name or {reviewingCac.prefix} number differs, resolve the
              discrepancy before approving.
            </p>
          )}
          <Label htmlFor="review-notes">Background-check findings</Label>
          <Textarea
            id="review-notes"
            minLength={10}
            maxLength={2000}
            value={reviewNotes}
            disabled={Boolean(isApproving)}
            onChange={(event) => setReviewNotes(event.target.value)}
          />
          <DialogFooter>
            <Button
              variant="outline"
              disabled={Boolean(isApproving)}
              onClick={() => setApprovalOrgId(null)}
            >
              Cancel
            </Button>
            <Button
              disabled={Boolean(isApproving) || reviewNotes.trim().length < 10}
              onClick={() => approvalOrgId && handleApprove(approvalOrgId)}
            >
              {isApproving ? "Approving…" : "Approve cooperative"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showRejectDialog} onOpenChange={setShowRejectDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Cooperative Registration</DialogTitle>
            <DialogDescription>
              Record the background-check reason. Any verified payment remains
              recorded for separate refund review; rejecting does not issue a
              refund.
            </DialogDescription>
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
                minLength={10}
                maxLength={2000}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowRejectDialog(false)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleRejectConfirm}
              disabled={rejectReason.trim().length < 10 || isRejecting}
            >
              {isRejecting && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}
              Reject Cooperative
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
