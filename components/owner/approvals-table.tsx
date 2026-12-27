"use client";
import {
  cacType,
  societyType,
  evidenceChecks,
  pendingSocietyReview,
} from "@/lib/cac-registration";
import { CorrectionDialog } from "./correction-dialog";
import { CacReview } from "@/components/owner/cac-review";

import type { Organization } from "@/lib/types";
import { BusinessSummary } from "./business-summary";
import {
  type Invoice,
  registrationReceipts,
  readyForCheck,
  planName,
  lagosDate,
} from "@/lib/platform-billing";
import { Button } from "@/components/ui/button";
import { Check, X, Loader2, ChevronDown } from "lucide-react";
import { useEffect, useState } from "react";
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
  organizations: ReviewOrg[];
  status: "pending" | "processed";
  payments?: Invoice[];
}
type ReviewOrg = Pick<
  Organization,
  | "id"
  | "name"
  | "cooperative_id"
  | "email"
  | "phone"
  | "status"
  | "registration_type"
  | "registration_number"
  | "date_of_registration"
  | "subscription_plan"
  | "created_at"
  | "approved_at"
  | "rejection_reason"
  | "address"
  | "social_links"
  | "business_description"
> & {
  approved_by?: string;
  evidence?: { position: string; cvn: string } | null;
  rejected_at?: string;
  primary_contact_person?: string;
  primary_sector?: string;
  issuing_authority?: string;
};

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
  useEffect(() => setLocalOrgs(organizations), [organizations]);
  const [approvalOrgId, setApprovalOrgId] = useState<string | null>(null);
  const reviewingCac = cacType(
    localOrgs.find((org) => org.id === approvalOrgId)?.registration_type,
  );
  const reviewingSociety = societyType(
    localOrgs.find((o) => o.id === approvalOrgId)?.registration_type,
  );
  const [checks, setChecks] = useState<Record<string, boolean>>({});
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
        body: JSON.stringify({ orgId, reviewNotes, checks }),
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
    setRejectReason("");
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

  const receipt = registrationReceipts(payments, billingMode);
  if (!localOrgs.length)
    return (
      <div className="rounded-xl border bg-white px-5 py-8 text-center text-sm text-slate-500">
        {status === "pending"
          ? "No background checks outstanding."
          : "No recent decisions."}
      </div>
    );
  return (
    <>
      <div className="space-y-3">
        {localOrgs.map((o) => {
          const payment = receipt(o);
          const pending =
            status === "pending" &&
            (readyForCheck(o, payment) || pendingSocietyReview(o));
          return (
            <details
              key={o.id}
              className="group overflow-hidden rounded-2xl border bg-white text-sm shadow-sm"
            >
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 px-5 py-4 hover:bg-slate-50">
                <div className="min-w-0 flex-1 basis-52">
                  <h3 className="break-words text-base font-semibold">
                    {o.name}
                  </h3>
                  <p className="mt-1 text-xs text-slate-600">
                    {o.cooperative_id} ·{" "}
                    {lagosDate(o.rejected_at || o.approved_at || o.created_at)}
                  </p>
                </div>
                <span>{planName(o.subscription_plan)}</span>
                <span
                  className={
                    "rounded-full px-3 py-1 text-xs font-medium " +
                    (o.rejected_at
                      ? "bg-rose-50 text-rose-900"
                      : "bg-emerald-50 text-emerald-800")
                  }
                >
                  {status === "pending"
                    ? "Ready for review"
                    : o.rejected_at
                      ? "Declined"
                      : "Approved"}
                </span>
                <span className="flex items-center gap-1 font-medium text-indigo-700">
                  {pending ? "Review" : "Details"}
                  <ChevronDown size={15} className="group-open:rotate-180" />
                </span>
              </summary>
              <div className="space-y-4 border-t p-5">
                <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {[
                    ["Contact", o.primary_contact_person],
                    ["Official email", o.email],
                    ["Phone", o.phone],
                    ["Primary sector", o.primary_sector],
                    [
                      "Registration",
                      [o.issuing_authority, o.registration_number]
                        .filter(Boolean)
                        .join(" · "),
                    ],
                    ["Address", o.address],
                  ].map(([label, value]) => (
                    <div key={label} className="min-w-0">
                      <dt className="text-xs text-slate-500">{label}</dt>
                      <dd className="mt-1 break-words">{value || "—"}</dd>
                    </div>
                  ))}
                </dl>
                <BusinessSummary organization={o} />
                <CacReview organization={o} />
                {pendingSocietyReview(o) && (
                  <p className="text-sm text-amber-800">
                    Workspace open · Financial review pending. Approval
                    preserves the current subscription dates.
                  </p>
                )}
                {payment && (
                  <p className="break-all text-xs text-slate-600">
                    {payment.mode === "test" ? "Test payment" : "Payment"}{" "}
                    verified automatically · {lagosDate(payment.paid_at)} ·{" "}
                    {payment.reference}
                  </p>
                )}
                {o.rejection_reason && (
                  <p className="break-words text-rose-800">
                    {o.rejection_reason}
                  </p>
                )}
                {o.rejected_at && payment?.mode === "live" && (
                  <p className="text-amber-800">
                    Payment retained for refund review. No automatic refund was
                    issued.
                  </p>
                )}
                <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-4">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="mr-auto text-slate-600"
                    disabled={!!emailBusy}
                    onClick={() => resendEmail(o.id)}
                  >
                    {emailBusy === o.id
                      ? "Sending…"
                      : pending
                        ? "Resend registration email"
                        : "Resend decision email"}
                  </Button>
                  {pending && societyType(o.registration_type) && (
                    <CorrectionDialog id={o.id} name={o.name} />
                  )}
                  {pending && (
                    <>
                      <Button
                        variant="outline"
                        className="text-rose-700"
                        onClick={() => handleRejectClick(o.id)}
                      >
                        <X size={15} />
                        Decline
                      </Button>
                      <Button
                        className="bg-indigo-700 hover:bg-indigo-800"
                        onClick={() => {
                          setChecks({});
                          setApprovalOrgId(o.id);
                          setReviewNotes("");
                        }}
                      >
                        <Check size={15} />
                        Approve cooperative
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </details>
          );
        })}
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
              Confirm that you reviewed the documents and background of{" "}
              {localOrgs.find((o) => o.id === approvalOrgId)?.name}. Approval
              starts the subscription term.
            </DialogDescription>
          </DialogHeader>
          {reviewingCac && (
            <p className="text-sm text-muted-foreground">
              Include the result of your CAC search and document comparison. If
              the name or {reviewingCac.prefix} number differs, resolve the
              discrepancy before approving.
            </p>
          )}
          {reviewingSociety && (
            <div className="space-y-2">
              {Object.entries(evidenceChecks).map(([key, label]) => (
                <label key={key} className="flex items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={!!checks[key]}
                    onChange={(e) =>
                      setChecks({ ...checks, [key]: e.target.checked })
                    }
                  />
                  {label}
                </label>
              ))}
            </div>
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
              disabled={
                Boolean(isApproving) ||
                (reviewingSociety !== null &&
                  Object.keys(evidenceChecks).some((k) => !checks[k])) ||
                reviewNotes.trim().length < 10
              }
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
            <DialogTitle>Decline registration</DialogTitle>
            <DialogDescription>
              Record the reason for declining{" "}
              {localOrgs.find((o) => o.id === selectedOrgId)?.name}. Any refund
              requires separate review.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="reason">Reason for declining</Label>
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
              Decline registration
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
