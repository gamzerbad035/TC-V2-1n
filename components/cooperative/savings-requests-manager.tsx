"use client"

import { useEffect, useState, useCallback } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { 
  CheckCircle2, 
  XCircle, 
  Clock, 
  Eye,
  TrendingUp,
  ArrowUpFromLine,
  Loader2,
  RefreshCw,
  AlertCircle,
} from "lucide-react"
import { toast } from "sonner"

interface SavingsRequest {
  id: string
  member_id: string
  enrollment_id: string
  request_type: "contribution" | "withdrawal"
  amount: number
  status: "pending" | "approved" | "rejected"
  notes?: string
  reason?: string
  reviewed_by?: string
  reviewed_at?: string
  created_at: string
  member: {
    id?: string
    first_name: string
    last_name: string
    full_name?: string
    email: string
  }
  enrollment: {
    savings_program: {
      program_name: string
    }
    current_balance: number
  }
}

interface SavingsRequestsManagerProps {
  organizationId: string
}

export function SavingsRequestsManager({ organizationId }: SavingsRequestsManagerProps) {
  const [loading, setLoading] = useState(true)
  const [requests, setRequests] = useState<SavingsRequest[]>([])
  const [selectedRequest, setSelectedRequest] = useState<SavingsRequest | null>(null)
  const [reviewDialogOpen, setReviewDialogOpen] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [reviewNotes, setReviewNotes] = useState("")
  const [activeTab, setActiveTab] = useState("pending")
  const [error, setError] = useState<string | null>(null)
  const [retryCount, setRetryCount] = useState(0)

  const fetchRequests = useCallback(async (isRetry = false) => {
    if (!isRetry) {
      setLoading(true)
    }
    setError(null)

    try {
      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), 15000) // 15 second timeout

      const res = await fetch("/api/cooperative/savings-requests", {
        signal: controller.signal,
        headers: {
          "Cache-Control": "no-cache",
        },
      })
      
      clearTimeout(timeoutId)

      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || data.details || `Server error: ${res.status}`)
      }

      const data = await res.json()
      setRequests(data.requests || [])
      setRetryCount(0) // Reset retry count on success
    } catch (err: any) {
      console.error("[v0] Error fetching requests:", err)
      
      let errorMessage = "Failed to load requests"
      
      if (err.name === "AbortError") {
        errorMessage = "Request timed out. Please check your connection and try again."
      } else if (err.message?.includes("NetworkError") || err.message?.includes("Failed to fetch")) {
        errorMessage = "Network error. Please check your internet connection."
      } else if (err.message) {
        errorMessage = err.message
      }

      setError(errorMessage)
      
      // Auto-retry up to 2 times for network errors
      if (retryCount < 2 && (err.name === "AbortError" || err.message?.includes("network"))) {
        setRetryCount(prev => prev + 1)
        setTimeout(() => fetchRequests(true), 2000) // Retry after 2 seconds
      }
    } finally {
      setLoading(false)
    }
  }, [retryCount])

  useEffect(() => {
    fetchRequests()
  }, [fetchRequests])

  const handleReview = (request: SavingsRequest) => {
    setSelectedRequest(request)
    setReviewNotes("")
    setReviewDialogOpen(true)
  }

  const handleApproveReject = async (action: "approve" | "reject") => {
    if (!selectedRequest) return

    setProcessing(true)

    try {
      const res = await fetch(`/api/cooperative/savings-requests/${selectedRequest.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          notes: reviewNotes,
        }),
      })

      const data = await res.json()

      if (res.ok) {
        toast.success(`Request ${action}d successfully`)
        setReviewDialogOpen(false)
        setSelectedRequest(null)
        fetchRequests()
      } else {
        toast.error(data.error || `Failed to ${action} request`)
      }
    } catch (error) {
      console.error(`[v0] Error ${action}ing request:`, error)
      toast.error("An error occurred")
    } finally {
      setProcessing(false)
    }
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
    }).format(amount || 0)
  }

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString("en-NG", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    })
  }

  const getStatusBadge = (status: string) => {
    const variants: Record<string, { variant: "default" | "secondary" | "destructive" | "outline"; className: string }> = {
      pending: { variant: "secondary", className: "bg-amber-100 text-amber-800" },
      approved: { variant: "default", className: "bg-green-100 text-green-800" },
      rejected: { variant: "destructive", className: "bg-red-100 text-red-800" },
    }
    return variants[status] || variants.pending
  }

  const pendingRequests = requests.filter((r) => r.status === "pending")
  const reviewedRequests = requests.filter((r) => r.status !== "pending")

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
            <Skeleton className="h-4 w-72" />
          </CardHeader>
          <CardContent className="space-y-4">
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
          </CardContent>
        </Card>
      </div>
    )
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
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => fetchRequests()}
                  disabled={loading}
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <RefreshCw className="h-4 w-4 mr-2" />
                  )}
                  Try Again
                </Button>
              </div>
              {retryCount > 0 && (
                <p className="text-xs mt-2 text-muted-foreground">
                  Auto-retry attempt {retryCount} of 2...
                </p>
              )}
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      {/* Stats with Refresh */}
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-lg font-semibold">Overview</h2>
        <Button
          variant="outline"
          size="sm"
          onClick={() => fetchRequests()}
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
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-3">
            <CardDescription className="text-xs">Pending Requests</CardDescription>
            <CardTitle className="text-2xl text-amber-600">{pendingRequests.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-3">
            <CardDescription className="text-xs">Approved</CardDescription>
            <CardTitle className="text-2xl text-green-600">
              {requests.filter((r) => r.status === "approved").length}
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
          <CardTitle>Savings Requests</CardTitle>
          <CardDescription>Review and approve member savings requests</CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList className="mb-4">
              <TabsTrigger value="pending">
                Pending ({pendingRequests.length})
              </TabsTrigger>
              <TabsTrigger value="reviewed">
                Reviewed ({reviewedRequests.length})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="pending" className="space-y-3">
              {pendingRequests.length === 0 ? (
                <div className="py-12 text-center">
                  <Clock className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <h3 className="text-lg font-medium">No pending requests</h3>
                  <p className="text-sm text-muted-foreground">All requests have been reviewed</p>
                </div>
              ) : (
                pendingRequests.map((request) => (
                  <div
                    key={request.id}
                    className="flex items-center justify-between p-4 border rounded-lg hover:bg-muted/50"
                  >
                    <div className="flex items-start gap-4 flex-1">
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center ${
                          request.request_type === "contribution"
                            ? "bg-green-100 text-green-600"
                            : "bg-red-100 text-red-600"
                        }`}
                      >
                        {request.request_type === "contribution" ? (
                          <TrendingUp className="h-5 w-5" />
                        ) : (
                          <ArrowUpFromLine className="h-5 w-5" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-4">
                          <div>
                            <p className="font-medium">
                              {request.member?.full_name || `${request.member?.first_name || ""} ${request.member?.last_name || ""}`.trim() || "Unknown Member"}
                            </p>
                            <p className="text-sm text-muted-foreground">{request.member?.email || "N/A"}</p>
                          </div>
                          <Badge {...getStatusBadge(request.status)} className="shrink-0">
                            {request.status}
                          </Badge>
                        </div>
                        <div className="mt-2 space-y-1 text-sm">
                          <p className="text-muted-foreground">
                            <span className="font-medium">Program:</span> {request.enrollment?.savings_program?.program_name || "Unknown Program"}
                          </p>
                          <p className="text-muted-foreground">
                            <span className="font-medium">Type:</span> {request.request_type}
                          </p>
                          <p className="text-muted-foreground">
                            <span className="font-medium">Amount:</span> {formatCurrency(request.amount)}
                          </p>
                          <p className="text-muted-foreground">
                            <span className="font-medium">Current Balance:</span>{" "}
                            {formatCurrency(request.enrollment?.current_balance || 0)}
                          </p>
                          {request.reason && (
                            <p className="text-muted-foreground">
                              <span className="font-medium">Reason:</span> {request.reason}
                            </p>
                          )}
                          <p className="text-xs text-muted-foreground">{formatDate(request.created_at)}</p>
                        </div>
                      </div>
                    </div>
                    <Button size="sm" onClick={() => handleReview(request)} className="ml-4">
                      <Eye className="h-4 w-4 mr-2" />
                      Review
                    </Button>
                  </div>
                ))
              )}
            </TabsContent>

            <TabsContent value="reviewed" className="space-y-3">
              {reviewedRequests.length === 0 ? (
                <div className="py-12 text-center">
                  <Clock className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <h3 className="text-lg font-medium">No reviewed requests</h3>
                  <p className="text-sm text-muted-foreground">Reviewed requests will appear here</p>
                </div>
              ) : (
                reviewedRequests.map((request) => (
                  <div
                    key={request.id}
                    className="flex items-center justify-between p-4 border rounded-lg"
                  >
                    <div className="flex items-start gap-4 flex-1">
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center ${
                          request.request_type === "contribution"
                            ? "bg-green-100 text-green-600"
                            : "bg-red-100 text-red-600"
                        }`}
                      >
                        {request.request_type === "contribution" ? (
                          <TrendingUp className="h-5 w-5" />
                        ) : (
                          <ArrowUpFromLine className="h-5 w-5" />
                        )}
                      </div>
                      <div className="flex-1">
                        <div className="flex items-start justify-between gap-4">
                          <div>
                            <p className="font-medium">
                              {request.member?.full_name || `${request.member?.first_name || ""} ${request.member?.last_name || ""}`.trim() || "Unknown Member"}
                            </p>
                            <p className="text-sm text-muted-foreground">{request.member?.email || "N/A"}</p>
                          </div>
                          <Badge {...getStatusBadge(request.status)}>
                            {request.status}
                          </Badge>
                        </div>
                        <div className="mt-2 space-y-1 text-sm">
                          <p className="text-muted-foreground">
                            <span className="font-medium">Program:</span> {request.enrollment?.savings_program?.program_name || "Unknown Program"}
                          </p>
                          <p className="text-muted-foreground">
                            <span className="font-medium">Amount:</span> {formatCurrency(request.amount)}
                          </p>
                          {request.notes && (
                            <p className="text-muted-foreground">
                              <span className="font-medium">Notes:</span> {request.notes}
                            </p>
                          )}
                          <p className="text-xs text-muted-foreground">
                            Reviewed: {request.reviewed_at ? formatDate(request.reviewed_at) : "N/A"}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {/* Review Dialog */}
      <Dialog open={reviewDialogOpen} onOpenChange={setReviewDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Review Savings Request</DialogTitle>
            <DialogDescription>
              Carefully review the request details before approving or rejecting
            </DialogDescription>
          </DialogHeader>

          {selectedRequest && (
            <div className="space-y-4 py-4">
              {/* Member Info */}
              <div className="bg-muted p-4 rounded-lg space-y-2">
                <h4 className="font-semibold text-sm">Member Information</h4>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <p className="text-muted-foreground">Name</p>
                    <p className="font-medium">
                      {selectedRequest.member?.full_name || `${selectedRequest.member?.first_name || ""} ${selectedRequest.member?.last_name || ""}`.trim() || "Unknown Member"}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Email</p>
                    <p className="font-medium">{selectedRequest.member?.email || "N/A"}</p>
                  </div>
                </div>
              </div>

              {/* Request Details */}
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="text-muted-foreground">Program</Label>
                    <p className="font-medium">{selectedRequest.enrollment?.savings_program?.program_name || "Unknown Program"}</p>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Request Type</Label>
                    <Badge
                      className={
                        selectedRequest.request_type === "contribution"
                          ? "bg-green-100 text-green-800"
                          : "bg-red-100 text-red-800"
                      }
                    >
                      {selectedRequest.request_type}
                    </Badge>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="text-muted-foreground">Requested Amount</Label>
                    <p className="text-2xl font-bold text-[#0055E7]">
                      {formatCurrency(selectedRequest.amount)}
                    </p>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Current Balance</Label>
                    <p className="text-2xl font-bold">
                      {formatCurrency(selectedRequest.enrollment?.current_balance || 0)}
                    </p>
                  </div>
                </div>

                {selectedRequest.request_type === "withdrawal" && (
                  <div className="bg-amber-50 border border-amber-200 p-3 rounded-lg text-sm">
                    <p className="font-medium text-amber-800">Balance After Withdrawal</p>
                    <p className="text-xl font-bold text-amber-900">
                      {formatCurrency((selectedRequest.enrollment?.current_balance || 0) - selectedRequest.amount)}
                    </p>
                  </div>
                )}
              </div>

              {/* Review Notes */}
              <div className="space-y-2">
                <Label>Review Notes</Label>
                <Textarea
                  placeholder="Add any notes about this decision..."
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  rows={3}
                />
              </div>
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setReviewDialogOpen(false)} disabled={processing}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => handleApproveReject("reject")}
              disabled={processing}
            >
              {processing ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  <XCircle className="mr-2 h-4 w-4" />
                  Reject
                </>
              )}
            </Button>
            <Button onClick={() => handleApproveReject("approve")} disabled={processing}>
              {processing ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  <CheckCircle2 className="mr-2 h-4 w-4" />
                  Approve
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
