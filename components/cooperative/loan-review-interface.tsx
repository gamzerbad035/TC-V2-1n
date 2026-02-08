"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  CheckCircle2,
  XCircle,
  Clock,
  User,
  Mail,
  Phone,
  DollarSign,
  Calendar,
  FileText,
  AlertTriangle,
  TrendingUp,
  Shield,
} from "lucide-react"
import { format } from "date-fns"
import { toast } from "sonner"

interface Loan {
  id: string
  amount: number
  interest_rate: number
  loan_term_months: number
  purpose: string
  status: string
  created_at: string
  members: {
    full_name: string
    email: string
    phone: string
    member_number: string
    total_savings: number
    credit_score: number
  }
  loan_guarantors: Array<{
    id: string
    approval_status: string
    approved_at: string
    rejection_reason: string
    members: {
      full_name: string
      email: string
      phone: string
    }
  }>
}

export function LoanReviewInterface() {
  const [loans, setLoans] = useState<Loan[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedLoan, setSelectedLoan] = useState<Loan | null>(null)
  const [reviewDialogOpen, setReviewDialogOpen] = useState(false)
  const [reviewAction, setReviewAction] = useState<"approve" | "reject">("approve")
  const [notes, setNotes] = useState("")
  const [processing, setProcessing] = useState(false)
  const [statusFilter, setStatusFilter] = useState("pending_approval")

  useEffect(() => {
    fetchLoans()
  }, [statusFilter])

  const fetchLoans = async () => {
    try {
      const res = await fetch(`/api/cooperative/loans/review?status=${statusFilter}`, {
        credentials: "include",
      })

      if (res.ok) {
        const data = await res.json()
        setLoans(data.loans)
      } else {
        toast.error("Failed to load loans")
      }
    } catch (error) {
      console.error("Error fetching loans:", error)
      toast.error("Failed to load loans")
    } finally {
      setLoading(false)
    }
  }

  const handleReview = async () => {
    if (!selectedLoan) return

    setProcessing(true)
    try {
      const res = await fetch("/api/cooperative/loans/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          loanId: selectedLoan.id,
          action: reviewAction,
          notes,
        }),
      })

      const data = await res.json()

      if (res.ok) {
        toast.success(data.message)
        setReviewDialogOpen(false)
        setNotes("")
        fetchLoans()
      } else {
        toast.error(data.error || "Failed to process review")
      }
    } catch (error) {
      console.error("Error reviewing loan:", error)
      toast.error("An error occurred")
    } finally {
      setProcessing(false)
    }
  }

  const openReviewDialog = (loan: Loan, action: "approve" | "reject") => {
    setSelectedLoan(loan)
    setReviewAction(action)
    setReviewDialogOpen(true)
  }

  const calculateMonthlyPayment = (amount: number, rate: number, months: number) => {
    const monthlyRate = rate / 100 / 12
    return (
      (amount * monthlyRate * Math.pow(1 + monthlyRate, months)) /
      (Math.pow(1 + monthlyRate, months) - 1)
    )
  }

  const allGuarantorsApproved = (loan: Loan) => {
    return loan.loan_guarantors.every((g) => g.approval_status === "approved")
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="text-muted-foreground">Loading loans...</div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold text-foreground">Loan Review</h2>
        <p className="text-muted-foreground">Review and manage loan applications</p>
      </div>

      {/* Status Filter */}
      <Tabs value={statusFilter} onValueChange={setStatusFilter}>
        <TabsList>
          <TabsTrigger value="pending_approval">Pending Review</TabsTrigger>
          <TabsTrigger value="approved">Approved</TabsTrigger>
          <TabsTrigger value="rejected">Rejected</TabsTrigger>
        </TabsList>
      </Tabs>

      {/* Loans List */}
      {loans.length === 0 ? (
        <Card>
          <CardContent className="py-8">
            <div className="text-center text-muted-foreground">No loans found</div>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {loans.map((loan) => {
            const monthlyPayment = calculateMonthlyPayment(
              loan.amount,
              loan.interest_rate,
              loan.loan_term_months
            )
            const totalRepayment = monthlyPayment * loan.loan_term_months
            const guarantorsApproved = allGuarantorsApproved(loan)

            return (
              <Card key={loan.id} className="hover:shadow-md transition-shadow">
                <CardHeader>
                  <div className="flex items-start justify-between">
                    <div className="space-y-1">
                      <CardTitle className="text-lg flex items-center gap-2">
                        <User className="h-4 w-4" />
                        {loan.members.full_name}
                        <Badge variant="outline">{loan.members.member_number}</Badge>
                      </CardTitle>
                      <CardDescription>Applied {format(new Date(loan.created_at), "PPP")}</CardDescription>
                    </div>
                    <Badge
                      variant={
                        loan.status === "approved"
                          ? "default"
                          : loan.status === "rejected"
                            ? "destructive"
                            : "secondary"
                      }
                    >
                      {loan.status.replace("_", " ")}
                    </Badge>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  {/* Loan Details Grid */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="space-y-1">
                      <div className="text-xs text-muted-foreground">Loan Amount</div>
                      <div className="text-lg font-semibold text-foreground">
                        ₦{loan.amount.toLocaleString()}
                      </div>
                    </div>
                    <div className="space-y-1">
                      <div className="text-xs text-muted-foreground">Interest Rate</div>
                      <div className="text-lg font-semibold text-foreground">{loan.interest_rate}%</div>
                    </div>
                    <div className="space-y-1">
                      <div className="text-xs text-muted-foreground">Term</div>
                      <div className="text-lg font-semibold text-foreground">{loan.loan_term_months} months</div>
                    </div>
                    <div className="space-y-1">
                      <div className="text-xs text-muted-foreground">Monthly Payment</div>
                      <div className="text-lg font-semibold text-foreground">
                        ₦{monthlyPayment.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                      </div>
                    </div>
                  </div>

                  {/* Purpose */}
                  <div className="space-y-1">
                    <div className="text-xs text-muted-foreground flex items-center gap-1">
                      <FileText className="h-3 w-3" />
                      Purpose
                    </div>
                    <div className="text-sm text-foreground">{loan.purpose}</div>
                  </div>

                  {/* Member Info */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3 bg-muted/50 rounded-lg">
                    <div className="flex items-center gap-2 text-sm">
                      <Mail className="h-4 w-4 text-muted-foreground" />
                      <span className="text-foreground">{loan.members.email}</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <Phone className="h-4 w-4 text-muted-foreground" />
                      <span className="text-foreground">{loan.members.phone}</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <TrendingUp className="h-4 w-4 text-muted-foreground" />
                      <span className="text-foreground">
                        Savings: ₦{loan.members.total_savings?.toLocaleString() || 0}
                      </span>
                    </div>
                  </div>

                  {/* Guarantors */}
                  {loan.loan_guarantors.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-sm font-medium text-foreground flex items-center gap-2">
                        <Shield className="h-4 w-4" />
                        Guarantors ({loan.loan_guarantors.length})
                      </div>
                      <div className="space-y-2">
                        {loan.loan_guarantors.map((guarantor) => (
                          <div
                            key={guarantor.id}
                            className="flex items-center justify-between p-2 bg-muted/30 rounded"
                          >
                            <div className="text-sm text-foreground">{guarantor.members.full_name}</div>
                            <Badge
                              variant={
                                guarantor.approval_status === "approved"
                                  ? "default"
                                  : guarantor.approval_status === "rejected"
                                    ? "destructive"
                                    : "secondary"
                              }
                            >
                              {guarantor.approval_status}
                            </Badge>
                          </div>
                        ))}
                      </div>
                      {!guarantorsApproved && statusFilter === "pending_approval" && (
                        <div className="flex items-start gap-2 p-2 bg-yellow-500/10 rounded text-sm text-yellow-700 dark:text-yellow-400">
                          <AlertTriangle className="h-4 w-4 mt-0.5" />
                          <span>Waiting for all guarantors to approve</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Actions */}
                  {loan.status === "pending_approval" && (
                    <div className="flex gap-2 pt-2">
                      <Button
                        onClick={() => openReviewDialog(loan, "approve")}
                        disabled={!guarantorsApproved}
                        className="flex-1"
                      >
                        <CheckCircle2 className="mr-2 h-4 w-4" />
                        Approve
                      </Button>
                      <Button
                        variant="destructive"
                        onClick={() => openReviewDialog(loan, "reject")}
                        className="flex-1"
                      >
                        <XCircle className="mr-2 h-4 w-4" />
                        Reject
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {/* Review Dialog */}
      <Dialog open={reviewDialogOpen} onOpenChange={setReviewDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {reviewAction === "approve" ? "Approve Loan" : "Reject Loan"}
            </DialogTitle>
            <DialogDescription>
              {reviewAction === "approve"
                ? "This will approve the loan and create a repayment schedule."
                : "Please provide a reason for rejecting this loan application."}
            </DialogDescription>
          </DialogHeader>

          {selectedLoan && (
            <div className="space-y-4">
              <div className="p-4 bg-muted/50 rounded-lg space-y-2">
                <div className="font-medium text-foreground">{selectedLoan.members.full_name}</div>
                <div className="text-2xl font-bold text-foreground">
                  ₦{selectedLoan.amount.toLocaleString()}
                </div>
                <div className="text-sm text-muted-foreground">
                  {selectedLoan.loan_term_months} months at {selectedLoan.interest_rate}% interest
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="notes">
                  {reviewAction === "approve" ? "Notes (Optional)" : "Rejection Reason *"}
                </Label>
                <Textarea
                  id="notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={
                    reviewAction === "approve"
                      ? "Add any notes about this approval..."
                      : "Explain why this loan is being rejected..."
                  }
                  rows={4}
                />
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setReviewDialogOpen(false)} disabled={processing}>
              Cancel
            </Button>
            <Button
              onClick={handleReview}
              disabled={processing || (reviewAction === "reject" && !notes.trim())}
              variant={reviewAction === "approve" ? "default" : "destructive"}
            >
              {processing ? "Processing..." : reviewAction === "approve" ? "Approve Loan" : "Reject Loan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
