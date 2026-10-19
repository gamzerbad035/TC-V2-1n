"use client";

import { useEffect, useState, useCallback } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  CheckCircle2,
  XCircle,
  Clock,
  Eye,
  Loader2,
  RefreshCw,
  AlertCircle,
  Banknote,
  User,
  Building2,
  Send,
} from "lucide-react";
import { toast } from "sonner";

interface WithdrawalRequest {
  id: string;
  member_id: string;
  savings_plan_id: string;
  amount: number;
  reason: string;
  status: "pending" | "approved" | "rejected" | "disbursed";
  bank_account_number: string;
  bank_account_name: string;
  bank_code: string;
  rejection_reason?: string;
  processed_by?: string;
  processed_at?: string;
  created_at: string;
  members: {
    id: string;
    full_name: string;
    first_name: string;
    last_name: string;
    email: string;
    phone: string;
    member_id: string;
    bank_account_number: string;
    bank_account_name: string;
    bank_code: string;
    bank_name: string;
  };
  savings_plans: {
    id: string;
    plan_name: string;
    current_amount: number;
    target_amount: number;
  };
}

interface WithdrawalRequestsManagerProps {
  organizationId: string;
}

const NIGERIAN_BANKS: Record<string, string> = {
  "044": "Access Bank",
  "023": "Citibank Nigeria",
  "063": "Diamond Bank",
  "050": "Ecobank Nigeria",
  "084": "Enterprise Bank",
  "070": "Fidelity Bank",
  "011": "First Bank of Nigeria",
  "214": "First City Monument Bank",
  "058": "Guaranty Trust Bank",
  "030": "Heritage Bank",
  "301": "Jaiz Bank",
  "082": "Keystone Bank",
  "014": "MainStreet Bank",
  "076": "Polaris Bank",
  "039": "Stanbic IBTC Bank",
  "232": "Sterling Bank",
  "032": "Union Bank of Nigeria",
  "033": "United Bank for Africa",
  "215": "Unity Bank",
  "035": "Wema Bank",
  "057": "Zenith Bank",
  "100": "Opay",
  "101": "PalmPay",
  "102": "Kuda Bank",
  "103": "Moniepoint",
};

export function WithdrawalRequestsManager({
  organizationId,
}: WithdrawalRequestsManagerProps) {
  const [loading, setLoading] = useState(true);
  const [requests, setRequests] = useState<WithdrawalRequest[]>([]);
  const [selectedRequest, setSelectedRequest] =
    useState<WithdrawalRequest | null>(null);
  const [reviewDialogOpen, setReviewDialogOpen] = useState(false);
  const [disburseDialogOpen, setDisburseDialogOpen] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [activeTab, setActiveTab] = useState("pending");
  const [error, setError] = useState<string | null>(null);

  const fetchRequests = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/cooperative/withdrawal-requests", {
        headers: { "Cache-Control": "no-cache" },
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Server error: ${res.status}`);
      }

      const data = await res.json();
      setRequests(data.requests || []);
    } catch (err: any) {
      console.error("[v0] Error fetching requests:", err);
      setError(err.message || "Failed to load requests");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  const handleReview = (request: WithdrawalRequest) => {
    setSelectedRequest(request);
    setRejectionReason("");
    setReviewDialogOpen(true);
  };

  const handleDisburse = (request: WithdrawalRequest) => {
    setSelectedRequest(request);
    setDisburseDialogOpen(true);
  };

  const handleAction = async (action: "approve" | "reject" | "disburse") => {
    if (!selectedRequest) return;

    if (action === "reject" && !rejectionReason.trim()) {
      toast.error("Please provide a reason for rejection");
      return;
    }

    setProcessing(true);

    try {
      const res = await fetch(
        `/api/cooperative/withdrawal-requests/${selectedRequest.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action,
            rejection_reason: rejectionReason,
          }),
        },
      );

      const data = await res.json();

      if (res.ok) {
        toast.success(data.message || `Request ${action}ed successfully`);
        setReviewDialogOpen(false);
        setDisburseDialogOpen(false);
        setSelectedRequest(null);
        fetchRequests();
      } else {
        toast.error(data.error || `Failed to ${action} request`);
      }
    } catch (error) {
      console.error(`[v0] Error ${action}ing request:`, error);
      toast.error("An error occurred");
    } finally {
      setProcessing(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
    }).format(amount || 0);
  };

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString("en-NG", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const getStatusBadge = (status: string) => {
    const variants: Record<string, { className: string }> = {
      pending: { className: "bg-amber-100 text-amber-800" },
      approved: { className: "bg-blue-100 text-blue-800" },
      rejected: { className: "bg-red-100 text-red-800" },
      disbursed: { className: "bg-green-100 text-green-800" },
    };
    return variants[status] || variants.pending;
  };

  const getBankName = (code: string) => {
    return NIGERIAN_BANKS[code] || code;
  };

  const getMemberName = (member: WithdrawalRequest["members"]) => {
    return (
      member.full_name ||
      `${member.first_name || ""} ${member.last_name || ""}`.trim() ||
      "Unknown"
    );
  };

  const pendingRequests = requests.filter((r) => r.status === "pending");
  const approvedRequests = requests.filter((r) => r.status === "approved");
  const completedRequests = requests.filter((r) =>
    ["rejected", "disbursed"].includes(r.status),
  );

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="grid gap-4 md:grid-cols-3">
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
        <Card>
          <CardHeader>
            <Skeleton className="h-6 w-48" />
          </CardHeader>
          <CardContent>
            <Skeleton className="h-64" />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (error) {
    return (
      <Card className="border-destructive/50">
        <CardContent className="pt-6">
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Failed to Load Requests</AlertTitle>
            <AlertDescription className="mt-2">
              <p className="mb-3">{error}</p>
              <Button variant="outline" size="sm" onClick={fetchRequests}>
                <RefreshCw className="h-4 w-4 mr-2" />
                Try Again
              </Button>
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Stats */}
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-lg font-semibold">Overview</h2>
        <Button
          variant="outline"
          size="sm"
          onClick={fetchRequests}
          disabled={loading}
        >
          {loading ? (
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
          ) : (
            <RefreshCw className="h-4 w-4 mr-2" />
          )}
          Refresh
        </Button>
      </div>
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-3">
            <CardDescription className="text-xs">Pending</CardDescription>
            <CardTitle className="text-2xl text-amber-600">
              {pendingRequests.length}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-3">
            <CardDescription className="text-xs">
              Ready to Disburse
            </CardDescription>
            <CardTitle className="text-2xl text-blue-600">
              {approvedRequests.length}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-3">
            <CardDescription className="text-xs">Disbursed</CardDescription>
            <CardTitle className="text-2xl text-green-600">
              {requests.filter((r) => r.status === "disbursed").length}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-3">
            <CardDescription className="text-xs">Rejected</CardDescription>
            <CardTitle className="text-2xl text-red-600">
              {requests.filter((r) => r.status === "rejected").length}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Requests List */}
      <Card>
        <CardHeader>
          <CardTitle>Withdrawal Requests</CardTitle>
          <CardDescription>
            Review and process member withdrawal requests
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList className="mb-4">
              <TabsTrigger value="pending">
                Pending ({pendingRequests.length})
              </TabsTrigger>
              <TabsTrigger value="approved">
                Ready to Disburse ({approvedRequests.length})
              </TabsTrigger>
              <TabsTrigger value="completed">
                Completed ({completedRequests.length})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="pending">
              {pendingRequests.length === 0 ? (
                <div className="py-12 text-center">
                  <Clock className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <h3 className="text-lg font-medium">No pending requests</h3>
                  <p className="text-sm text-muted-foreground">
                    All requests have been reviewed
                  </p>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Member</TableHead>
                      <TableHead>Savings Plan</TableHead>
                      <TableHead>Amount</TableHead>
                      <TableHead>Bank Details</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pendingRequests.map((request) => (
                      <TableRow key={request.id}>
                        <TableCell>
                          <div>
                            <p className="font-medium">
                              {getMemberName(request.members)}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {request.members.member_id}
                            </p>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div>
                            <p className="font-medium">
                              {request.savings_plans?.plan_name || "N/A"}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              Balance:{" "}
                              {formatCurrency(
                                request.savings_plans?.current_amount || 0,
                              )}
                            </p>
                          </div>
                        </TableCell>
                        <TableCell className="font-semibold text-red-600">
                          {formatCurrency(request.amount)}
                        </TableCell>
                        <TableCell>
                          <div className="text-sm">
                            <p>
                              {request.members.bank_account_name ||
                                "No bank details"}
                            </p>
                            <p className="text-muted-foreground">
                              {request.members.bank_account_number} -{" "}
                              {getBankName(request.members.bank_code)}
                            </p>
                          </div>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {formatDate(request.created_at)}
                        </TableCell>
                        <TableCell>
                          <Button
                            size="sm"
                            onClick={() => handleReview(request)}
                          >
                            <Eye className="h-4 w-4 mr-2" />
                            Review
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </TabsContent>

            <TabsContent value="approved">
              {approvedRequests.length === 0 ? (
                <div className="py-12 text-center">
                  <Banknote className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <h3 className="text-lg font-medium">
                    No requests ready for disbursement
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    Approved requests will appear here
                  </p>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Member</TableHead>
                      <TableHead>Amount</TableHead>
                      <TableHead>Bank Details</TableHead>
                      <TableHead>Approved</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {approvedRequests.map((request) => (
                      <TableRow key={request.id}>
                        <TableCell>
                          <div>
                            <p className="font-medium">
                              {getMemberName(request.members)}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {request.members.email}
                            </p>
                          </div>
                        </TableCell>
                        <TableCell className="font-semibold text-blue-600">
                          {formatCurrency(request.amount)}
                        </TableCell>
                        <TableCell>
                          <div className="text-sm">
                            <p className="font-medium">
                              {request.members.bank_account_name}
                            </p>
                            <p className="text-muted-foreground">
                              {request.members.bank_account_number}
                            </p>
                            <p className="text-muted-foreground">
                              {getBankName(request.members.bank_code)}
                            </p>
                          </div>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {request.processed_at
                            ? formatDate(request.processed_at)
                            : "N/A"}
                        </TableCell>
                        <TableCell>
                          <Button
                            size="sm"
                            className="bg-green-600 hover:bg-green-700"
                            onClick={() => handleDisburse(request)}
                          >
                            <Send className="h-4 w-4 mr-2" />
                            Disburse
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </TabsContent>

            <TabsContent value="completed">
              {completedRequests.length === 0 ? (
                <div className="py-12 text-center">
                  <CheckCircle2 className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <h3 className="text-lg font-medium">No completed requests</h3>
                  <p className="text-sm text-muted-foreground">
                    Completed requests will appear here
                  </p>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Member</TableHead>
                      <TableHead>Amount</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Processed</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {completedRequests.map((request) => (
                      <TableRow key={request.id}>
                        <TableCell>
                          <p className="font-medium">
                            {getMemberName(request.members)}
                          </p>
                        </TableCell>
                        <TableCell>{formatCurrency(request.amount)}</TableCell>
                        <TableCell>
                          <Badge
                            className={getStatusBadge(request.status).className}
                          >
                            {request.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {request.processed_at
                            ? formatDate(request.processed_at)
                            : "N/A"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {/* Review Dialog */}
      <Dialog open={reviewDialogOpen} onOpenChange={setReviewDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Review Withdrawal Request</DialogTitle>
            <DialogDescription>
              Review the member details and bank information before approving
            </DialogDescription>
          </DialogHeader>

          {selectedRequest && (
            <div className="space-y-4 py-4">
              {/* Member Info */}
              <div className="bg-muted p-4 rounded-lg space-y-3">
                <div className="flex items-center gap-2">
                  <User className="h-4 w-4 text-muted-foreground" />
                  <h4 className="font-semibold text-sm">Member Information</h4>
                </div>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-muted-foreground">Name</p>
                    <p className="font-medium">
                      {getMemberName(selectedRequest.members)}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Member ID</p>
                    <p className="font-medium">
                      {selectedRequest.members.member_id}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Email</p>
                    <p className="font-medium">
                      {selectedRequest.members.email}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Phone</p>
                    <p className="font-medium">
                      {selectedRequest.members.phone || "N/A"}
                    </p>
                  </div>
                </div>
              </div>

              {/* Bank Details */}
              <div className="bg-blue-50 p-4 rounded-lg space-y-3 border border-blue-200">
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-blue-600" />
                  <h4 className="font-semibold text-sm text-blue-800">
                    Disbursement Bank Account
                  </h4>
                </div>
                {selectedRequest.members.bank_account_number ? (
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <p className="text-blue-600">Account Name</p>
                      <p className="font-medium text-blue-900">
                        {selectedRequest.members.bank_account_name}
                      </p>
                    </div>
                    <div>
                      <p className="text-blue-600">Account Number</p>
                      <p className="font-medium text-blue-900 font-mono">
                        {selectedRequest.members.bank_account_number}
                      </p>
                    </div>
                    <div className="col-span-2">
                      <p className="text-blue-600">Bank</p>
                      <p className="font-medium text-blue-900">
                        {getBankName(selectedRequest.members.bank_code)}
                      </p>
                    </div>
                  </div>
                ) : (
                  <Alert variant="destructive">
                    <AlertCircle className="h-4 w-4" />
                    <AlertDescription>
                      Member has not added bank details to their profile
                    </AlertDescription>
                  </Alert>
                )}
              </div>

              {/* Request Details */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label className="text-muted-foreground">Savings Plan</Label>
                  <p className="font-medium">
                    {selectedRequest.savings_plans?.plan_name || "N/A"}
                  </p>
                </div>
                <div>
                  <Label className="text-muted-foreground">
                    Current Balance
                  </Label>
                  <p className="font-medium">
                    {formatCurrency(
                      selectedRequest.savings_plans?.current_amount || 0,
                    )}
                  </p>
                </div>
                <div>
                  <Label className="text-muted-foreground">
                    Requested Amount
                  </Label>
                  <p className="text-2xl font-bold text-red-600">
                    {formatCurrency(selectedRequest.amount)}
                  </p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Request Date</Label>
                  <p className="font-medium">
                    {formatDate(selectedRequest.created_at)}
                  </p>
                </div>
              </div>

              {selectedRequest.reason && (
                <div>
                  <Label className="text-muted-foreground">Reason</Label>
                  <p className="mt-1 p-3 bg-muted rounded-lg text-sm">
                    {selectedRequest.reason}
                  </p>
                </div>
              )}

              {/* Rejection Reason Input */}
              <div className="space-y-2">
                <Label>Rejection Reason (required if rejecting)</Label>
                <Textarea
                  placeholder="Enter reason for rejection..."
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  rows={3}
                />
              </div>
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setReviewDialogOpen(false)}
              disabled={processing}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => handleAction("reject")}
              disabled={processing || !rejectionReason.trim()}
            >
              {processing ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <XCircle className="h-4 w-4 mr-2" />
              )}
              Reject
            </Button>
            <Button
              className="bg-green-600 hover:bg-green-700"
              onClick={() => handleAction("approve")}
              disabled={
                processing || !selectedRequest?.members.bank_account_number
              }
            >
              {processing ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4 mr-2" />
              )}
              Approve
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Disburse Dialog */}
      <Dialog open={disburseDialogOpen} onOpenChange={setDisburseDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Confirm Disbursement</DialogTitle>
            <DialogDescription>
              Transfer funds from cooperative account to member&apos;s bank
              account
            </DialogDescription>
          </DialogHeader>

          {selectedRequest && (
            <div className="space-y-4 py-4">
              <Alert>
                <AlertDescription>
                  Receiving virtual accounts accept incoming payments only.
                  Complete the external payout from your authorized funding
                  source and verify bank confirmation before recording
                  disbursement.
                </AlertDescription>
              </Alert>

              {/* Member Destination Account */}
              <Alert className="bg-green-50 border-green-200">
                <Banknote className="h-4 w-4 text-green-600" />
                <AlertTitle className="text-green-800">
                  Transfer To (Member Account)
                </AlertTitle>
                <AlertDescription className="text-green-700 mt-2 space-y-1">
                  <p>
                    <strong>Amount:</strong>{" "}
                    {formatCurrency(selectedRequest.amount)}
                  </p>
                  <p>
                    <strong>Name:</strong>{" "}
                    {selectedRequest.members.bank_account_name}
                  </p>
                  <p>
                    <strong>Account:</strong>{" "}
                    {selectedRequest.members.bank_account_number}
                  </p>
                  <p>
                    <strong>Bank:</strong>{" "}
                    {getBankName(selectedRequest.members.bank_code)}
                  </p>
                </AlertDescription>
              </Alert>

              <div className="p-3 bg-muted rounded-lg">
                <p className="text-sm text-muted-foreground">
                  <strong>Instructions:</strong> Log in to your bank&apos;s
                  internet banking or mobile app and transfer the amount shown
                  above to the member&apos;s account. After completing the
                  transfer, click &quot;Mark as Disbursed&quot; to update the
                  record.
                </p>
              </div>
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setDisburseDialogOpen(false)}
              disabled={processing}
            >
              Cancel
            </Button>
            <Button
              className="bg-green-600 hover:bg-green-700"
              onClick={() => handleAction("disburse")}
              disabled={processing}
            >
              {processing ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4 mr-2" />
              )}
              Mark as Disbursed
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
