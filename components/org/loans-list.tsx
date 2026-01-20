"use client"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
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
import { createClient } from "@/lib/supabase/client"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { CheckCircle, XCircle, Eye, User, Briefcase, Users } from "lucide-react"

interface LoansListProps {
  loans: any[]
  organizationId: string
  userId: string
}

export function LoansList({ loans, organizationId, userId }: LoansListProps) {
  const router = useRouter()
  const [loading, setLoading] = useState<string | null>(null)
  const [selectedLoan, setSelectedLoan] = useState<any | null>(null)
  const [showDetails, setShowDetails] = useState(false)
  const [showReject, setShowReject] = useState(false)
  const [rejectReason, setRejectReason] = useState("")

  const handleApprove = async (loanId: string) => {
    setLoading(loanId)
    const supabase = createClient()

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      const { error } = await supabase
        .from("loans")
        .update({
          status: "approved",
          approval_date: new Date().toISOString(),
          approved_by: userId,
        })
        .eq("id", loanId)
        .eq("organization_id", organizationId)

      if (error) throw error

      // Create notification for member
      const loan = loans.find((l) => l.id === loanId)
      if (loan) {
        await supabase.from("notifications").insert({
          organization_id: organizationId,
          member_id: loan.member_id,
          notification_type: "loan_approved",
          title: "Loan Approved",
          message: `Your loan application for ₦${Number(loan.loan_amount).toLocaleString()} has been approved.`,
          related_entity_type: "loan",
          related_entity_id: loanId,
        })

        await supabase.from("staff_activity_logs").insert({
          organization_id: organizationId,
          user_id: userId,
          member_id: loan.member_id,
          staff_name: user?.email || "Admin",
          staff_email: user?.email,
          staff_role: "admin",
          action: "Approved Loan",
          action_category: "loan_management",
          target_type: "loan",
          target_id: loanId,
          target_name: `${loan.members?.full_name} - ₦${Number(loan.loan_amount).toLocaleString()}`,
          details: {
            loan_code: loan.loan_types?.code,
            loan_amount: loan.loan_amount,
            member_name: loan.members?.full_name,
            member_id: loan.member_id,
            approval_date: new Date().toISOString(),
          },
        })
      }

      router.refresh()
    } catch (error) {
      console.error("Error approving loan:", error)
      alert("Failed to approve loan")
    } finally {
      setLoading(null)
    }
  }

  const handleReject = async () => {
    if (!selectedLoan) return
    setLoading(selectedLoan.id)
    const supabase = createClient()

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      const { error } = await supabase
        .from("loans")
        .update({
          status: "rejected",
          notes: rejectReason,
        })
        .eq("id", selectedLoan.id)
        .eq("organization_id", organizationId)

      if (error) throw error

      // Create notification for member
      await supabase.from("notifications").insert({
        organization_id: organizationId,
        member_id: selectedLoan.member_id,
        notification_type: "loan_rejected",
        title: "Loan Rejected",
        message: `Your loan application for ₦${Number(selectedLoan.loan_amount).toLocaleString()} has been rejected.${rejectReason ? ` Reason: ${rejectReason}` : ""}`,
        related_entity_type: "loan",
        related_entity_id: selectedLoan.id,
      })

      await supabase.from("staff_activity_logs").insert({
        organization_id: organizationId,
        user_id: userId,
        member_id: selectedLoan.member_id,
        staff_name: user?.email || "Admin",
        staff_email: user?.email,
        staff_role: "admin",
        action: "Rejected Loan",
        action_category: "loan_management",
        target_type: "loan",
        target_id: selectedLoan.id,
        target_name: `${selectedLoan.members?.full_name} - ₦${Number(selectedLoan.loan_amount).toLocaleString()}`,
        details: {
          loan_code: selectedLoan.loan_types?.code,
          loan_amount: selectedLoan.loan_amount,
          member_name: selectedLoan.members?.full_name,
          member_id: selectedLoan.member_id,
          rejection_reason: rejectReason,
          rejection_date: new Date().toISOString(),
        },
      })

      setShowReject(false)
      setRejectReason("")
      setSelectedLoan(null)
      router.refresh()
    } catch (error) {
      console.error("Error rejecting loan:", error)
      alert("Failed to reject loan")
    } finally {
      setLoading(null)
    }
  }

  const openRejectDialog = (loan: any) => {
    setSelectedLoan(loan)
    setShowReject(true)
  }

  const openDetailsDialog = (loan: any) => {
    setSelectedLoan(loan)
    setShowDetails(true)
  }

  if (loans.length === 0) {
    return <p className="text-center text-sm text-muted-foreground py-8">No loan applications yet</p>
  }

  const pendingLoans = loans.filter((l) => l.status === "pending")
  const otherLoans = loans.filter((l) => l.status !== "pending")

  return (
    <div className="space-y-6">
      {/* Pending Loans Section */}
      {pendingLoans.length > 0 && (
        <div className="space-y-4">
          <h3 className="text-sm font-semibold text-orange-600 flex items-center gap-2">
            <span className="w-2 h-2 bg-orange-500 rounded-full animate-pulse" />
            Pending Approval ({pendingLoans.length})
          </h3>
          {pendingLoans.map((loan) => (
            <LoanCard
              key={loan.id}
              loan={loan}
              loading={loading}
              onApprove={handleApprove}
              onReject={openRejectDialog}
              onViewDetails={openDetailsDialog}
            />
          ))}
        </div>
      )}

      {/* Other Loans Section */}
      {otherLoans.length > 0 && (
        <div className="space-y-4">
          {pendingLoans.length > 0 && (
            <h3 className="text-sm font-semibold text-muted-foreground">Other Applications</h3>
          )}
          {otherLoans.map((loan) => (
            <LoanCard
              key={loan.id}
              loan={loan}
              loading={loading}
              onApprove={handleApprove}
              onReject={openRejectDialog}
              onViewDetails={openDetailsDialog}
            />
          ))}
        </div>
      )}

      {/* Loan Details Dialog */}
      <Dialog open={showDetails} onOpenChange={setShowDetails}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Loan Application Details</DialogTitle>
            <DialogDescription>Application #{selectedLoan?.loan_number}</DialogDescription>
          </DialogHeader>

          {selectedLoan && (
            <div className="space-y-6">
              {/* Member Info */}
              <Card>
                <CardHeader className="py-3">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <User className="h-4 w-4" />
                    Applicant Information
                  </CardTitle>
                </CardHeader>
                <CardContent className="py-3">
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <span className="text-muted-foreground">Name:</span>
                      <p className="font-medium">{selectedLoan.members?.full_name || "N/A"}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Member ID:</span>
                      <p className="font-mono text-xs">{selectedLoan.members?.member_id || selectedLoan.member_id}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Email:</span>
                      <p>{selectedLoan.members?.email || "N/A"}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Phone:</span>
                      <p>{selectedLoan.members?.phone || selectedLoan.applicant_phone || "N/A"}</p>
                    </div>
                    <div className="col-span-2">
                      <span className="text-muted-foreground">Address:</span>
                      <p>{selectedLoan.applicant_address || "N/A"}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Loan Details */}
              <Card>
                <CardHeader className="py-3">
                  <CardTitle className="text-sm">Loan Details</CardTitle>
                </CardHeader>
                <CardContent className="py-3">
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <span className="text-muted-foreground">Amount:</span>
                      <p className="font-semibold text-lg">₦{Number(selectedLoan.loan_amount).toLocaleString()}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Interest Rate:</span>
                      <p className="font-medium">{selectedLoan.interest_rate}%</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Duration:</span>
                      <p>{selectedLoan.duration_months} months</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Monthly Payment:</span>
                      <p>₦{Number(selectedLoan.monthly_payment).toLocaleString()}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Total Repayment:</span>
                      <p className="font-semibold">₦{Number(selectedLoan.total_amount).toLocaleString()}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Purpose:</span>
                      <p>{selectedLoan.purpose || "N/A"}</p>
                    </div>
                    {selectedLoan.additional_notes && (
                      <div className="col-span-2">
                        <span className="text-muted-foreground">Additional Notes:</span>
                        <p>{selectedLoan.additional_notes}</p>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>

              {/* Employment Details */}
              {selectedLoan.employment_status && (
                <Card>
                  <CardHeader className="py-3">
                    <CardTitle className="text-sm flex items-center gap-2">
                      <Briefcase className="h-4 w-4" />
                      Employment Information
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="py-3">
                    <div className="grid grid-cols-2 gap-3 text-sm">
                      <div>
                        <span className="text-muted-foreground">Status:</span>
                        <p className="capitalize">{selectedLoan.employment_status?.replace("_", " ")}</p>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Monthly Income:</span>
                        <p>₦{Number(selectedLoan.monthly_income || 0).toLocaleString()}</p>
                      </div>
                      {selectedLoan.employer_name && (
                        <div className="col-span-2">
                          <span className="text-muted-foreground">Employer:</span>
                          <p>{selectedLoan.employer_name}</p>
                        </div>
                      )}
                      {selectedLoan.employer_address && (
                        <div className="col-span-2">
                          <span className="text-muted-foreground">Employer Address:</span>
                          <p>{selectedLoan.employer_address}</p>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Guarantors */}
              {(selectedLoan.guarantor1_name || selectedLoan.guarantor2_name) && (
                <Card>
                  <CardHeader className="py-3">
                    <CardTitle className="text-sm flex items-center gap-2">
                      <Users className="h-4 w-4" />
                      Guarantors
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="py-3 space-y-4">
                    {selectedLoan.guarantor1_name && (
                      <div className="p-3 bg-muted rounded-lg">
                        <p className="font-medium text-sm mb-2">Guarantor 1</p>
                        <div className="grid grid-cols-2 gap-2 text-sm">
                          <div>
                            <span className="text-muted-foreground">Name:</span> {selectedLoan.guarantor1_name}
                          </div>
                          <div>
                            <span className="text-muted-foreground">Phone:</span> {selectedLoan.guarantor1_phone}
                          </div>
                          <div>
                            <span className="text-muted-foreground">Relationship:</span>{" "}
                            {selectedLoan.guarantor1_relationship}
                          </div>
                          {selectedLoan.guarantor1_occupation && (
                            <div>
                              <span className="text-muted-foreground">Occupation:</span>{" "}
                              {selectedLoan.guarantor1_occupation}
                            </div>
                          )}
                          {selectedLoan.guarantor1_email && (
                            <div>
                              <span className="text-muted-foreground">Email:</span> {selectedLoan.guarantor1_email}
                            </div>
                          )}
                          {selectedLoan.guarantor1_address && (
                            <div className="col-span-2">
                              <span className="text-muted-foreground">Address:</span> {selectedLoan.guarantor1_address}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                    {selectedLoan.guarantor2_name && (
                      <div className="p-3 bg-muted rounded-lg">
                        <p className="font-medium text-sm mb-2">Guarantor 2</p>
                        <div className="grid grid-cols-2 gap-2 text-sm">
                          <div>
                            <span className="text-muted-foreground">Name:</span> {selectedLoan.guarantor2_name}
                          </div>
                          <div>
                            <span className="text-muted-foreground">Phone:</span> {selectedLoan.guarantor2_phone}
                          </div>
                          <div>
                            <span className="text-muted-foreground">Relationship:</span>{" "}
                            {selectedLoan.guarantor2_relationship}
                          </div>
                          {selectedLoan.guarantor2_occupation && (
                            <div>
                              <span className="text-muted-foreground">Occupation:</span>{" "}
                              {selectedLoan.guarantor2_occupation}
                            </div>
                          )}
                          {selectedLoan.guarantor2_email && (
                            <div>
                              <span className="text-muted-foreground">Email:</span> {selectedLoan.guarantor2_email}
                            </div>
                          )}
                          {selectedLoan.guarantor2_address && (
                            <div className="col-span-2">
                              <span className="text-muted-foreground">Address:</span> {selectedLoan.guarantor2_address}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}
            </div>
          )}

          <DialogFooter>
            {selectedLoan?.status === "pending" && (
              <div className="flex gap-2 w-full">
                <Button
                  variant="destructive"
                  onClick={() => {
                    setShowDetails(false)
                    openRejectDialog(selectedLoan)
                  }}
                  className="flex-1"
                >
                  <XCircle className="mr-2 h-4 w-4" />
                  Reject
                </Button>
                <Button
                  onClick={() => {
                    setShowDetails(false)
                    handleApprove(selectedLoan.id)
                  }}
                  disabled={loading === selectedLoan?.id}
                  className="flex-1"
                >
                  <CheckCircle className="mr-2 h-4 w-4" />
                  Approve
                </Button>
              </div>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reject Dialog */}
      <Dialog open={showReject} onOpenChange={setShowReject}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Loan Application</DialogTitle>
            <DialogDescription>Please provide a reason for rejecting this loan application.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Reason for Rejection</Label>
              <Textarea
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Enter reason for rejection..."
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowReject(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleReject} disabled={loading === selectedLoan?.id}>
              {loading === selectedLoan?.id ? "Rejecting..." : "Reject Application"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function LoanCard({
  loan,
  loading,
  onApprove,
  onReject,
  onViewDetails,
}: {
  loan: any
  loading: string | null
  onApprove: (id: string) => void
  onReject: (loan: any) => void
  onViewDetails: (loan: any) => void
}) {
  return (
    <div
      className={`rounded-lg border p-4 hover:border-primary/50 transition-colors ${
        loan.status === "pending" ? "border-orange-200 bg-orange-50/50" : "border-border"
      }`}
    >
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
        <div className="flex-1">
          <div className="flex items-center gap-3 flex-wrap">
            <div>
              <h3 className="font-semibold text-foreground">{loan.members?.full_name}</h3>
              <div className="flex items-center gap-2 mt-1">
                <p className="text-xs font-mono text-muted-foreground">{loan.loan_number}</p>
                {loan.loan_types?.code && (
                  <span className="text-xs font-semibold bg-blue-100 text-blue-700 px-2 py-0.5 rounded">
                    {loan.loan_types.code}
                  </span>
                )}
              </div>
            </div>
            <Badge
              variant={
                loan.status === "approved"
                  ? "default"
                  : loan.status === "pending"
                    ? "secondary"
                    : loan.status === "rejected"
                      ? "destructive"
                      : "outline"
              }
            >
              {loan.status}
            </Badge>
          </div>

          <div className="mt-3 grid gap-2 text-sm">
            <div className="flex items-center gap-4">
              <span className="text-muted-foreground">Amount:</span>
              <span className="font-semibold text-foreground">₦{Number(loan.loan_amount).toLocaleString()}</span>
            </div>
            <div className="flex items-center gap-4">
              <span className="text-muted-foreground">Duration:</span>
              <span className="text-foreground">
                {loan.duration_months} months @ {loan.interest_rate}%
              </span>
            </div>
            {loan.loan_types?.name && (
              <div className="flex items-center gap-4">
                <span className="text-muted-foreground">Loan Type:</span>
                <span className="text-foreground font-medium">{loan.loan_types.name}</span>
              </div>
            )}
            {loan.purpose && (
              <div className="flex items-center gap-4">
                <span className="text-muted-foreground">Purpose:</span>
                <span className="text-foreground truncate max-w-[200px]">{loan.purpose}</span>
              </div>
            )}
          </div>

          <div className="mt-2 text-xs text-muted-foreground">
            Applied: {new Date(loan.application_date).toLocaleDateString()}
            {loan.approval_date && ` • Approved: ${new Date(loan.approval_date).toLocaleDateString()}`}
          </div>
        </div>

        <div className="flex gap-2 flex-wrap">
          <Button variant="outline" size="sm" onClick={() => onViewDetails(loan)}>
            <Eye className="mr-1 h-3 w-3" />
            Details
          </Button>
          {loan.status === "pending" && (
            <>
              <Button variant="default" size="sm" onClick={() => onApprove(loan.id)} disabled={loading === loan.id}>
                {loading === loan.id ? "..." : "Approve"}
              </Button>
              <Button variant="outline" size="sm" onClick={() => onReject(loan)} className="text-destructive">
                Reject
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
