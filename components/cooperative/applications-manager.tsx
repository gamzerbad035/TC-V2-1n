"use client";

import { ServiceApplicationDetails } from "@/components/member/service-application-details";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  LoanAssessments,
  LoanAssessmentHistory,
} from "@/components/staff/loan-assessments";
import { LoanReviewTerms } from "@/components/cooperative/loan-review-terms";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import {
  CheckCircle2,
  XCircle,
  Clock,
  Banknote,
  FileText,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
} from "lucide-react";
import { Separator } from "@/components/ui/separator";

type Loan = {
  id: string;
  loan_amount: number;
  total_amount?: number;
  monthly_payment?: number;
  interest_rate: number;
  duration_months: number;
  purpose: string | null;
  status: string;
  rejection_reason: string | null;
  created_at: string;
  // Paystack DVA fields
  paystack_account_number?: string | null;
  paystack_account_name?: string | null;
  paystack_bank_name?: string | null;
  paystack_customer_code?: string | null;
  members: {
    full_name: string;
    member_id: string;
    email: string;
    phone?: string;
    address?: string;
    occupation?: string;
    bank_account_number?: string;
    bank_account_name?: string;
    bank_code?: string;
  } | null;
  loan_types: {
    name: string;
  } | null;
};

type ServiceApplication = {
  requested_amount?: number | null;
  purpose?: string | null;
  application_details?: any;
  admin_notes?: string | null;
  id: string;
  notes: string | null;
  status: string;
  rejection_reason: string | null;
  created_at: string;
  members: {
    full_name: string;
    member_id: string;
    email: string;
  } | null;
  cooperative_services: {
    service_name: string;
  } | null;
};

type ApplicationsManagerProps = {
  organizationId: string;
  initialLoans: Loan[];
  initialServices: ServiceApplication[];
};

export function ApplicationsManager({
  organizationId,
  initialLoans,
  initialServices,
}: ApplicationsManagerProps) {
  const [loans, setLoans] = useState<Loan[]>(initialLoans || []);
  const [services, setServices] = useState<ServiceApplication[]>(
    initialServices || [],
  );
  const [selectedItem, setSelectedItem] = useState<
    Loan | ServiceApplication | null
  >(null);
  const [isReviewDialogOpen, setIsReviewDialogOpen] = useState(false);
  const [reviewAction, setReviewAction] = useState<"approve" | "reject">(
    "approve",
  );
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [reviewError, setReviewError] = useState("");
  const router = useRouter();
  const [itemType, setItemType] = useState<"loan" | "service">("loan");

  const [approvalStep, setApprovalStep] = useState<1 | 2 | 3>(1);

  const { toast } = useToast();

  const handleReview = (
    item: Loan | ServiceApplication,
    action: "approve" | "reject",
    type: "loan" | "service",
  ) => {
    setSelectedItem(item);
    setReviewAction(action);
    setItemType(type);
    setNotes("");
    setReviewError("");
    setApprovalStep(1);
    setIsReviewDialogOpen(true);
  };

  const submitReview = async () => {
    if (!selectedItem || loading) return;
    if (reviewAction === "reject" && !notes.trim()) {
      setReviewError("Provide a reason for rejection.");
      return;
    }
    setLoading(true);
    setReviewError("");
    try {
      const endpoint =
        itemType === "loan"
          ? "/api/cooperative/loans/review"
          : "/api/cooperative/review-application";
      const body =
        itemType === "loan"
          ? { loanId: selectedItem.id, action: reviewAction, notes }
          : {
              applicationId: selectedItem.id,
              organizationId,
              status: reviewAction === "approve" ? "approved" : "rejected",
              adminNotes: notes,
            };
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok)
        throw Error(
          data.error || "The decision could not be saved. Please retry.",
        );
      const status =
        data.status || (reviewAction === "approve" ? "approved" : "rejected");
      if (itemType === "loan")
        setLoans((current) =>
          current.map((loan) =>
            loan.id === selectedItem.id
              ? {
                  ...loan,
                  status,
                  rejection_reason: status === "rejected" ? notes : null,
                }
              : loan,
          ),
        );
      else
        setServices((current) =>
          current.map((service) =>
            service.id === selectedItem.id ? { ...service, status } : service,
          ),
        );
      toast({
        title: "Decision saved",
        description: data.message || `Application ${status}.`,
      });
      setIsReviewDialogOpen(false);
      router.refresh();
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "The decision could not be saved. Please retry.";
      setReviewError(message);
      toast({
        title: "Review not saved",
        description: message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount: number | undefined | null) => {
    if (amount === undefined || amount === null) return "N/A";
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
    }).format(amount);
  };

  const safeLoans = Array.isArray(loans) ? loans : [];
  const safeServices = Array.isArray(services) ? services : [];

  const pendingLoans = safeLoans.filter((l) => l.status === "pending");
  const pendingServices = safeServices.filter((s) => s.status === "pending");
  const approvedLoans = safeLoans.filter((l) =>
    ["approved", "disbursed", "active", "completed", "defaulted"].includes(
      l.status,
    ),
  );
  const approvedServices = safeServices.filter((s) => s.status === "approved");
  const rejectedLoans = safeLoans.filter((l) => l.status === "rejected");
  const rejectedServices = safeServices.filter((s) => s.status === "rejected");

  const LoanCard = ({ loan }: { loan: Loan }) => {
    const memberName = loan.members?.full_name || "Unknown Member";
    const memberId = loan.members?.member_id || "N/A";
    const loanTypeName = loan.loan_types?.name || "General Loan";

    return (
      <Card className="p-6">
        <div className="flex items-start justify-between mb-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Banknote className="w-4 h-4 text-blue-600" />
              <h3 className="font-semibold text-lg">Loan Application</h3>
            </div>
            <p className="text-sm font-medium">{loanTypeName}</p>
            <p className="text-sm text-muted-foreground">
              {memberName} ({memberId})
            </p>
          </div>
          <div className="flex flex-col items-end gap-1">
            <Badge
              variant={
                loan.status === "approved" || loan.status === "disbursed"
                  ? "default"
                  : loan.status === "rejected"
                    ? "destructive"
                    : "secondary"
              }
            >
              {loan.status}
            </Badge>
          </div>
        </div>

        <div className="space-y-2 mb-4">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Requested Amount:</span>
            <span className="font-semibold">
              {formatCurrency(loan.loan_amount)}
            </span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Annual interest rate:</span>
            <span>{loan.interest_rate || 0}% p.a.</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Duration:</span>
            <span>{loan.duration_months || 0} months</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Applied On:</span>
            <span>
              {loan.created_at
                ? new Date(loan.created_at).toLocaleDateString("en-NG", {
                    timeZone: "Africa/Lagos",
                  })
                : "N/A"}
            </span>
          </div>
          {loan.purpose && (
            <div>
              <p className="text-sm text-muted-foreground mb-1">Purpose:</p>
              <p className="text-sm">{loan.purpose}</p>
            </div>
          )}
          {loan.rejection_reason && (
            <div>
              <p className="text-sm text-muted-foreground mb-1">
                Rejection Reason:
              </p>
              <p className="text-sm text-red-600">{loan.rejection_reason}</p>
            </div>
          )}
        </div>

        {loan.status === "pending" && (
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleReview(loan, "reject", "loan")}
              className="flex-1"
            >
              <XCircle className="w-4 h-4 mr-1" />
              Reject
            </Button>
            <Button
              size="sm"
              onClick={() => handleReview(loan, "approve", "loan")}
              className="flex-1"
            >
              <CheckCircle2 className="w-4 h-4 mr-1" />
              Approve
            </Button>
          </div>
        )}

        {loan.status !== "pending" && (
          <LoanAssessmentHistory loanId={loan.id} owner />
        )}
        {loan.status === "approved" && (
          <p className="rounded-lg border bg-muted/40 p-3 text-sm text-muted-foreground">
            Approved — awaiting separate funding review. Approval has not moved
            funds.
          </p>
        )}
      </Card>
    );
  };

  const ServiceCard = ({ service }: { service: ServiceApplication }) => {
    const memberName = service.members?.full_name || "Unknown Member";
    const memberId = service.members?.member_id || "N/A";
    const serviceName = service.cooperative_services?.service_name || "Service";

    return (
      <Card className="p-6">
        <div className="flex items-start justify-between mb-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <FileText className="w-4 h-4 text-purple-600" />
              <h3 className="font-semibold text-lg">Service Application</h3>
            </div>
            <p className="text-sm font-medium">{serviceName}</p>
            <p className="text-sm text-muted-foreground">
              {memberName} ({memberId})
            </p>
          </div>
          <Badge
            variant={
              service.status === "approved"
                ? "default"
                : service.status === "rejected"
                  ? "destructive"
                  : "secondary"
            }
          >
            {service.status}
          </Badge>
        </div>

        <div className="space-y-2 mb-4">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Applied On:</span>
            <span>
              {service.created_at
                ? new Date(service.created_at).toLocaleDateString("en-NG", {
                    timeZone: "Africa/Lagos",
                  })
                : "N/A"}
            </span>
          </div>
          {service.requested_amount != null && (
            <p className="text-sm">
              <span className="font-medium">Requested amount:</span> ₦
              {Number(service.requested_amount).toLocaleString("en-NG")}
            </p>
          )}
          {service.purpose && (
            <div className="text-sm">
              <p className="font-medium">Purpose</p>
              <p className="whitespace-pre-wrap">{service.purpose}</p>
            </div>
          )}
          <ServiceApplicationDetails details={service.application_details} />
          {service.admin_notes && service.status !== "pending" && (
            <p className="text-sm">Review note: {service.admin_notes}</p>
          )}
          {service.notes && (
            <div>
              <p className="text-sm text-muted-foreground mb-1">Notes:</p>
              <p className="text-sm">{service.notes}</p>
            </div>
          )}
          {service.rejection_reason && (
            <div>
              <p className="text-sm text-muted-foreground mb-1">
                Rejection Reason:
              </p>
              <p className="text-sm text-red-600">{service.rejection_reason}</p>
            </div>
          )}
        </div>

        {service.status === "pending" && (
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleReview(service, "reject", "service")}
              className="flex-1"
            >
              <XCircle className="w-4 h-4 mr-1" />
              Reject
            </Button>
            <Button
              size="sm"
              onClick={() => handleReview(service, "approve", "service")}
              className="flex-1"
            >
              <CheckCircle2 className="w-4 h-4 mr-1" />
              Approve
            </Button>
          </div>
        )}
      </Card>
    );
  };

  const renderApprovalDialogContent = () => {
    if (!selectedItem) return null;
    if (itemType !== "loan" || reviewAction === "reject")
      return (
        <div className="space-y-3">
          {itemType === "service" && (
            <>
              <p className="text-sm whitespace-pre-wrap">
                {(selectedItem as ServiceApplication).purpose}
              </p>
              <ServiceApplicationDetails
                details={
                  (selectedItem as ServiceApplication).application_details
                }
              />
            </>
          )}
          {itemType === "loan" && (
            <LoanAssessments loanId={selectedItem.id} owner />
          )}
          <Label htmlFor="review-notes">
            {reviewAction === "reject"
              ? "Reason for rejection"
              : "Review notes (optional)"}
          </Label>
          <Textarea
            id="review-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={1000}
            rows={4}
            placeholder={
              reviewAction === "reject"
                ? "Explain the decision to the member"
                : "Add your review notes"
            }
          />
        </div>
      );
    const loan = selectedItem as Loan;
    const steps = ["Applicant", "Loan terms", "Confirm decision"];
    return (
      <div className="space-y-6">
        <LoanAssessments loanId={loan.id} owner />
        <ol className="grid grid-cols-3 gap-2" aria-label="Loan approval steps">
          {steps.map((label, index) => (
            <li
              key={label}
              aria-current={approvalStep === index + 1 ? "step" : undefined}
              className={`rounded-lg border px-2 py-3 text-center text-xs font-medium ${approvalStep === index + 1 ? "border-primary bg-primary/5 text-primary" : "text-muted-foreground"}`}
            >
              <span className="mb-1 block text-sm">{index + 1}</span>
              {label}
            </li>
          ))}
        </ol>
        {approvalStep === 1 && (
          <Card className="space-y-4 p-5">
            <h3 className="font-semibold">Applicant details</h3>
            <dl className="grid gap-4 sm:grid-cols-2">
              {[
                ["Member", loan.members?.full_name || "Unavailable"],
                ["Member ID", loan.members?.member_id || "Unavailable"],
                ["Email", loan.members?.email || "Unavailable"],
                ["Phone", loan.members?.phone || "Not provided"],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="mt-1 break-words text-sm font-medium">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
            <Separator />
            <div>
              <p className="text-xs text-muted-foreground">Purpose</p>
              <p className="mt-1 text-sm">{loan.purpose || "Not provided"}</p>
            </div>
          </Card>
        )}
        {approvalStep === 2 && <LoanReviewTerms loan={loan} />}
        {approvalStep === 3 && (
          <div className="space-y-4">
            <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm leading-6">
              Approve {formatCurrency(loan.loan_amount)} for{" "}
              {loan.members?.full_name || "this member"}. This records your
              decision and makes the loan eligible for a separate funding
              review. No wallet debit, transfer or payout happens at this step.
            </div>
            <Label htmlFor="approval-notes">Review notes (optional)</Label>
            <Textarea
              id="approval-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={1000}
              rows={4}
              placeholder="Record your assessment and any conditions"
            />
          </div>
        )}
      </div>
    );
  };

  const renderDialogFooter = () => {
    if (itemType !== "loan" || reviewAction === "reject") {
      return (
        <DialogFooter>
          <Button
            variant="outline"
            disabled={loading}
            onClick={() => setIsReviewDialogOpen(false)}
          >
            Cancel
          </Button>
          <Button
            onClick={submitReview}
            disabled={loading || (reviewAction === "reject" && !notes.trim())}
            variant={reviewAction === "reject" ? "destructive" : "default"}
          >
            {loading
              ? "Processing..."
              : reviewAction === "approve"
                ? "Approve"
                : "Reject"}
          </Button>
        </DialogFooter>
      );
    }

    // Multi-step loan approval
    return (
      <DialogFooter className="flex justify-between sm:justify-between">
        <div>
          {approvalStep > 1 && (
            <Button
              variant="outline"
              disabled={loading}
              onClick={() => setApprovalStep((prev) => (prev - 1) as 1 | 2 | 3)}
            >
              <ArrowLeft className="w-4 h-4 mr-1" />
              Back
            </Button>
          )}
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            disabled={loading}
            onClick={() => setIsReviewDialogOpen(false)}
          >
            Cancel
          </Button>
          {approvalStep < 3 ? (
            <Button
              disabled={loading}
              onClick={() => setApprovalStep((prev) => (prev + 1) as 1 | 2 | 3)}
            >
              Next
              <ArrowRight className="w-4 h-4 ml-1" />
            </Button>
          ) : (
            <Button onClick={submitReview} disabled={loading}>
              {loading ? "Processing..." : "Confirm approval"}
            </Button>
          )}
        </div>
      </DialogFooter>
    );
  };

  if (safeLoans.length === 0 && safeServices.length === 0) {
    return (
      <Card className="p-12 text-center">
        <AlertCircle className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
        <h3 className="text-lg font-semibold mb-2">No Applications Yet</h3>
        <p className="text-muted-foreground">
          When members submit loan or service applications, they will appear
          here for review.
        </p>
      </Card>
    );
  }

  return (
    <>
      <Tabs defaultValue="pending">
        <TabsList>
          <TabsTrigger value="pending">
            Pending{" "}
            {pendingLoans.length + pendingServices.length > 0 &&
              `(${pendingLoans.length + pendingServices.length})`}
          </TabsTrigger>
          <TabsTrigger value="approved">
            Approved ({approvedLoans.length + approvedServices.length})
          </TabsTrigger>
          <TabsTrigger value="rejected">
            Rejected ({rejectedLoans.length + rejectedServices.length})
          </TabsTrigger>
          <TabsTrigger value="all">
            All ({safeLoans.length + safeServices.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="pending" className="mt-6">
          {pendingLoans.length === 0 && pendingServices.length === 0 ? (
            <Card className="p-12 text-center">
              <Clock className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
              <p className="text-muted-foreground">No pending applications</p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {pendingLoans.map((loan) => (
                <LoanCard key={loan.id} loan={loan} />
              ))}
              {pendingServices.map((service) => (
                <ServiceCard key={service.id} service={service} />
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="approved" className="mt-6">
          {approvedLoans.length === 0 && approvedServices.length === 0 ? (
            <Card className="p-12 text-center">
              <CheckCircle2 className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
              <p className="text-muted-foreground">No approved applications</p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {approvedLoans.map((loan) => (
                <LoanCard key={loan.id} loan={loan} />
              ))}
              {approvedServices.map((service) => (
                <ServiceCard key={service.id} service={service} />
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="rejected" className="mt-6">
          {rejectedLoans.length === 0 && rejectedServices.length === 0 ? (
            <Card className="p-12 text-center">
              <XCircle className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
              <p className="text-muted-foreground">No rejected applications</p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {rejectedLoans.map((loan) => (
                <LoanCard key={loan.id} loan={loan} />
              ))}
              {rejectedServices.map((service) => (
                <ServiceCard key={service.id} service={service} />
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="all" className="mt-6">
          {safeLoans.length === 0 && safeServices.length === 0 ? (
            <Card className="p-12 text-center">
              <AlertCircle className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
              <p className="text-muted-foreground">No applications found</p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {safeLoans.map((loan) => (
                <LoanCard key={loan.id} loan={loan} />
              ))}
              {safeServices.map((service) => (
                <ServiceCard key={service.id} service={service} />
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <Dialog
        open={isReviewDialogOpen}
        onOpenChange={(open) => {
          if (!loading) setIsReviewDialogOpen(open);
        }}
      >
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {reviewAction === "approve"
                ? itemType === "loan"
                  ? `Approve Loan - Step ${approvalStep} of 3`
                  : "Approve Service Application"
                : `Reject ${itemType === "loan" ? "Loan" : "Service"} Application`}
            </DialogTitle>
            <DialogDescription>
              {reviewAction === "approve" && itemType === "loan"
                ? approvalStep === 1
                  ? "Review the applicant's details before proceeding"
                  : approvalStep === 2
                    ? "Review the recorded interest and repayment terms"
                    : "Confirm the decision and add review notes"
                : reviewAction === "approve"
                  ? "Approve this service application"
                  : "Provide a reason for rejection"}
            </DialogDescription>
          </DialogHeader>

          {renderApprovalDialogContent()}
          {reviewError && (
            <p
              role="alert"
              className="rounded-lg border border-destructive/20 bg-destructive/5 p-3 text-sm text-destructive"
            >
              {reviewError}
            </p>
          )}
          {renderDialogFooter()}
        </DialogContent>
      </Dialog>
    </>
  );
}
