"use client";

import { ServiceApplicationDetails } from "@/components/member/service-application-details";
import { useState } from "react";
import { useRouter } from "next/navigation";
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
  FileText,
  AlertCircle,
} from "lucide-react";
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
  initialServices: ServiceApplication[];
};

export function ApplicationsManager({
  organizationId,
  initialServices,
}: ApplicationsManagerProps) {
  const [services, setServices] = useState<ServiceApplication[]>(
    initialServices || [],
  );
  const [selectedItem, setSelectedItem] = useState<ServiceApplication | null>(
    null,
  );
  const [isReviewDialogOpen, setIsReviewDialogOpen] = useState(false);
  const [reviewAction, setReviewAction] = useState<"approve" | "reject">(
    "approve",
  );
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [reviewError, setReviewError] = useState("");
  const router = useRouter();
  const { toast } = useToast();

  const handleReview = (
    item: ServiceApplication,
    action: "approve" | "reject",
  ) => {
    setSelectedItem(item);
    setReviewAction(action);
    setNotes("");
    setReviewError("");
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
      const endpoint = "/api/cooperative/review-application";
      const body = {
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

  const safeServices = Array.isArray(services) ? services : [];

  const pendingServices = safeServices.filter((s) => s.status === "pending");
  const approvedServices = safeServices.filter((s) => s.status === "approved");
  const rejectedServices = safeServices.filter((s) => s.status === "rejected");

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
              onClick={() => handleReview(service, "reject")}
              className="flex-1"
            >
              <XCircle className="w-4 h-4 mr-1" />
              Reject
            </Button>
            <Button
              size="sm"
              onClick={() => handleReview(service, "approve")}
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
    return (
      <div className="space-y-3">
        <p className="text-sm whitespace-pre-wrap">{selectedItem.purpose}</p>
        <ServiceApplicationDetails details={selectedItem.application_details} />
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
  };
  const renderDialogFooter = () => {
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
  };
  if (safeServices.length === 0) {
    return (
      <Card className="p-12 text-center">
        <AlertCircle className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
        <h3 className="text-lg font-semibold mb-2">No Applications Yet</h3>
        <p className="text-muted-foreground">
          Member requests will appear here for review.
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
            {pendingServices.length > 0 && `(${pendingServices.length})`}
          </TabsTrigger>
          <TabsTrigger value="approved">
            Approved ({approvedServices.length})
          </TabsTrigger>
          <TabsTrigger value="rejected">
            Rejected ({rejectedServices.length})
          </TabsTrigger>
          <TabsTrigger value="all">All ({safeServices.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="pending" className="mt-6">
          {pendingServices.length === 0 ? (
            <Card className="p-12 text-center">
              <Clock className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
              <p className="text-muted-foreground">No pending applications</p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {pendingServices.map((service) => (
                <ServiceCard key={service.id} service={service} />
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="approved" className="mt-6">
          {approvedServices.length === 0 ? (
            <Card className="p-12 text-center">
              <CheckCircle2 className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
              <p className="text-muted-foreground">No approved applications</p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {approvedServices.map((service) => (
                <ServiceCard key={service.id} service={service} />
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="rejected" className="mt-6">
          {rejectedServices.length === 0 ? (
            <Card className="p-12 text-center">
              <XCircle className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
              <p className="text-muted-foreground">No rejected applications</p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {rejectedServices.map((service) => (
                <ServiceCard key={service.id} service={service} />
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="all" className="mt-6">
          {safeServices.length === 0 ? (
            <Card className="p-12 text-center">
              <AlertCircle className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
              <p className="text-muted-foreground">No applications found</p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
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
                ? "Approve service request"
                : "Reject service request"}
            </DialogTitle>
            <DialogDescription>
              Check the request and confirm your decision.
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
