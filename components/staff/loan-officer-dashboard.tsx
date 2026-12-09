"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { toast } from "sonner"
import {
  Clock,
  CheckCircle,
  XCircle,
  Wallet,
  Search,
  Banknote,
  RefreshCw,
  AlertCircle,
  User,
  Phone,
  Loader2,
} from "lucide-react"

interface LoanApplication {
  id: string
  member_id: string
  loan_type_id: string
  loan_amount: number
  interest_rate: number
  duration_months: number
  monthly_payment: number
  total_amount: number
  amount_paid: number
  balance: number
  status: string
  purpose: string
  application_date: string
  created_at: string
  rejection_reason?: string
  members?: {
    id: string
    full_name: string
    member_id: string
    email: string
    phone: string
    virtual_account_number?: string
    virtual_account_bank?: string
  }
  loan_types?: {
    name: string
    code: string
    interest_rate: number
  }
}

interface LoanType {
  id: string
  name: string
  code: string
  interest_rate: number
}

interface CooperativeWallet {
  id: string
  balance: number
  total_loans_disbursed: number
  total_repayments_received: number
}

interface LoanOfficerDashboardProps {
  loanApplications: LoanApplication[]
  loanTypes: LoanType[]
  organizationId: string
  organizationSlug: string
  staffId: string
  staffName: string
  cooperativeWallet: CooperativeWallet | null
  isAdmin?: boolean
}

export function LoanOfficerDashboard({
  loanApplications,
  loanTypes,
  organizationId,
  organizationSlug,
  staffId,
  staffName,
  cooperativeWallet,
  isAdmin = false,
}: LoanOfficerDashboardProps) {
  const router = useRouter()
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedLoan, setSelectedLoan] = useState<LoanApplication | null>(null)
  const [actionType, setActionType] = useState<"approve" | "reject" | "disburse" | null>(null)
  const [rejectionReason, setRejectionReason] = useState("")
  const [isProcessing, setIsProcessing] = useState(false)

  const pendingLoans = loanApplications.filter((l) => l.status === "pending")
  const approvedLoans = loanApplications.filter((l) => l.status === "approved")
  const disbursedLoans = loanApplications.filter((l) => l.status === "disbursed" || l.status === "active")
  const rejectedLoans = loanApplications.filter((l) => l.status === "rejected")

  const walletBalance = cooperativeWallet?.balance || 0

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(amount || 0)
  }

  const formatDate = (date: string | null | undefined) => {
    if (!date) return "N/A"
    return new Date(date).toLocaleDateString("en-NG", {
      year: "numeric",
      month: "short",
      day: "numeric",
    })
  }

  const handleLoanAction = async () => {
    if (!selectedLoan || !actionType) return

    setIsProcessing(true)

    try {
      const response = await fetch(`/api/loans/${selectedLoan.id}/${actionType}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          approverName: staffName,
          rejectionReason: rejectionReason,
          rejection_reason: rejectionReason,
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || `Failed to ${actionType} loan`)
      }

      toast.success(`Loan ${actionType}d successfully`)
      setSelectedLoan(null)
      setActionType(null)
      setRejectionReason("")
      router.refresh()
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : "An error occurred"
      toast.error(errorMessage)
    } finally {
      setIsProcessing(false)
    }
  }

  const getStatusBadge = (status: string) => {
    const styles: Record<string, string> = {
      pending: "bg-yellow-50 text-yellow-700 border-yellow-200",
      approved: "bg-blue-50 text-blue-700 border-blue-200",
      disbursed: "bg-green-50 text-green-700 border-green-200",
      active: "bg-green-50 text-green-700 border-green-200",
      rejected: "bg-red-50 text-red-700 border-red-200",
    }

    return (
      <Badge variant="outline" className={styles[status] || ""}>
        {status.charAt(0).toUpperCase() + status.slice(1)}
      </Badge>
    )
  }

  const filterBySearch = (items: LoanApplication[]) => {
    if (!searchQuery) return items
    const query = searchQuery.toLowerCase()
    return items.filter(
      (item) =>
        item.members?.full_name?.toLowerCase().includes(query) ||
        item.members?.member_id?.toLowerCase().includes(query) ||
        item.members?.email?.toLowerCase().includes(query),
    )
  }

  const LoanCard = ({ loan }: { loan: LoanApplication }) => (
    <Card key={loan.id} className="hover:shadow-md transition-shadow">
      <CardContent className="p-4">
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center gap-2">
            {getStatusBadge(loan.status)}
            {loan.loan_types && <Badge variant="secondary">{loan.loan_types.name}</Badge>}
          </div>
          {loan.status === "pending" && (
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                className="text-green-600 border-green-600 hover:bg-green-50 bg-transparent"
                onClick={() => {
                  setSelectedLoan(loan)
                  setActionType("approve")
                }}
              >
                <CheckCircle className="w-4 h-4 mr-1" />
                Approve
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="text-red-600 border-red-600 hover:bg-red-50 bg-transparent"
                onClick={() => {
                  setSelectedLoan(loan)
                  setActionType("reject")
                }}
              >
                <XCircle className="w-4 h-4 mr-1" />
                Reject
              </Button>
            </div>
          )}
          {loan.status === "approved" && (
            <Button
              size="sm"
              className="bg-[#0055E7] hover:bg-[#0055E7]/90"
              onClick={() => {
                setSelectedLoan(loan)
                setActionType("disburse")
              }}
              disabled={walletBalance < loan.loan_amount}
            >
              <Banknote className="w-4 h-4 mr-1" />
              Disburse
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <div className="flex items-center gap-2 text-sm text-gray-500 mb-1">
              <User className="w-4 h-4" />
              Member
            </div>
            <p className="font-medium">{loan.members?.full_name || "Unknown"}</p>
            <p className="text-xs text-gray-500">{loan.members?.member_id || "N/A"}</p>
            {loan.members?.phone && (
              <p className="text-xs text-gray-500 flex items-center gap-1 mt-1">
                <Phone className="w-3 h-3" />
                {loan.members.phone}
              </p>
            )}
          </div>
          <div>
            <p className="text-sm text-gray-500 mb-1">Loan Amount</p>
            <p className="font-bold text-lg text-[#0055E7]">{formatCurrency(loan.loan_amount)}</p>
            <p className="text-xs text-gray-500">
              {loan.duration_months} months @ {loan.interest_rate}%
            </p>
          </div>
          <div>
            <p className="text-sm text-gray-500 mb-1">Purpose</p>
            <p className="font-medium">{loan.purpose || "Not specified"}</p>
          </div>
          <div>
            <p className="text-sm text-gray-500 mb-1">Applied</p>
            <p className="font-medium">{formatDate(loan.application_date || loan.created_at)}</p>
          </div>
        </div>

        {loan.rejection_reason && (
          <div className="mt-4 p-3 bg-red-50 rounded-lg border border-red-200">
            <p className="text-xs font-medium text-red-700 mb-1">Rejection Reason</p>
            <p className="text-sm text-red-600">{loan.rejection_reason}</p>
          </div>
        )}
      </CardContent>
    </Card>
  )

  return (
    <div className="space-y-6">
      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <Card className="bg-gradient-to-br from-yellow-50 to-yellow-100 border-yellow-200">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-yellow-700">Pending</p>
                <p className="text-2xl font-bold text-yellow-900">{pendingLoans.length}</p>
              </div>
              <Clock className="w-8 h-8 text-yellow-500" />
            </div>
          </CardContent>
        </Card>
        <Card className="bg-gradient-to-br from-blue-50 to-blue-100 border-blue-200">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-blue-700">Approved</p>
                <p className="text-2xl font-bold text-blue-900">{approvedLoans.length}</p>
              </div>
              <CheckCircle className="w-8 h-8 text-blue-500" />
            </div>
          </CardContent>
        </Card>
        <Card className="bg-gradient-to-br from-green-50 to-green-100 border-green-200">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-green-700">Disbursed</p>
                <p className="text-2xl font-bold text-green-900">{disbursedLoans.length}</p>
              </div>
              <Banknote className="w-8 h-8 text-green-500" />
            </div>
          </CardContent>
        </Card>
        <Card className="bg-gradient-to-br from-red-50 to-red-100 border-red-200">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-red-700">Rejected</p>
                <p className="text-2xl font-bold text-[#062363]">{rejectedLoans.length}</p>
              </div>
              <XCircle className="w-8 h-8 text-red-500" />
            </div>
          </CardContent>
        </Card>
        <Card className="bg-gradient-to-br from-[#0055E7]/10 to-[#0055E7]/20 border-[#0055E7]/30">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-[#0055E7]">Wallet</p>
                <p className="text-lg font-bold text-[#0055E7]">{formatCurrency(walletBalance)}</p>
              </div>
              <Wallet className="w-8 h-8 text-[#0055E7]" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Search */}
      <div className="flex items-center gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <Input
            placeholder="Search by member name, ID, or email..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>
        <Button variant="outline" onClick={() => router.refresh()}>
          <RefreshCw className="w-4 h-4 mr-2" />
          Refresh
        </Button>
      </div>

      {/* Empty State */}
      {loanApplications.length === 0 && (
        <Card className="border-dashed border-2">
          <CardContent className="p-12 text-center">
            <AlertCircle className="w-16 h-16 mx-auto mb-4 text-gray-300" />
            <h3 className="text-xl font-semibold text-gray-700 mb-2">No Loan Applications</h3>
            <p className="text-gray-500">When members apply for loans, they will appear here.</p>
          </CardContent>
        </Card>
      )}

      {/* Tabs */}
      {loanApplications.length > 0 && (
        <Tabs defaultValue="pending">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="pending">
              Pending
              {pendingLoans.length > 0 && (
                <span className="ml-2 bg-yellow-500 text-white text-xs px-2 py-0.5 rounded-full">
                  {pendingLoans.length}
                </span>
              )}
            </TabsTrigger>
            <TabsTrigger value="approved">
              Approved
              {approvedLoans.length > 0 && (
                <span className="ml-2 bg-blue-500 text-white text-xs px-2 py-0.5 rounded-full">
                  {approvedLoans.length}
                </span>
              )}
            </TabsTrigger>
            <TabsTrigger value="disbursed">Disbursed ({disbursedLoans.length})</TabsTrigger>
            <TabsTrigger value="rejected">Rejected ({rejectedLoans.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="pending" className="mt-6 space-y-4">
            {filterBySearch(pendingLoans).length === 0 ? (
              <Card>
                <CardContent className="p-8 text-center">
                  <Clock className="w-12 h-12 mx-auto mb-2 text-gray-300" />
                  <p className="text-gray-500">No pending loans</p>
                </CardContent>
              </Card>
            ) : (
              filterBySearch(pendingLoans).map((loan) => <LoanCard key={loan.id} loan={loan} />)
            )}
          </TabsContent>

          <TabsContent value="approved" className="mt-6 space-y-4">
            {filterBySearch(approvedLoans).length === 0 ? (
              <Card>
                <CardContent className="p-8 text-center">
                  <CheckCircle className="w-12 h-12 mx-auto mb-2 text-gray-300" />
                  <p className="text-gray-500">No approved loans awaiting disbursement</p>
                </CardContent>
              </Card>
            ) : (
              filterBySearch(approvedLoans).map((loan) => <LoanCard key={loan.id} loan={loan} />)
            )}
          </TabsContent>

          <TabsContent value="disbursed" className="mt-6 space-y-4">
            {filterBySearch(disbursedLoans).length === 0 ? (
              <Card>
                <CardContent className="p-8 text-center">
                  <Banknote className="w-12 h-12 mx-auto mb-2 text-gray-300" />
                  <p className="text-gray-500">No disbursed loans</p>
                </CardContent>
              </Card>
            ) : (
              filterBySearch(disbursedLoans).map((loan) => <LoanCard key={loan.id} loan={loan} />)
            )}
          </TabsContent>

          <TabsContent value="rejected" className="mt-6 space-y-4">
            {filterBySearch(rejectedLoans).length === 0 ? (
              <Card>
                <CardContent className="p-8 text-center">
                  <XCircle className="w-12 h-12 mx-auto mb-2 text-gray-300" />
                  <p className="text-gray-500">No rejected loans</p>
                </CardContent>
              </Card>
            ) : (
              filterBySearch(rejectedLoans).map((loan) => <LoanCard key={loan.id} loan={loan} />)
            )}
          </TabsContent>
        </Tabs>
      )}

      {/* Action Dialog */}
      <Dialog open={!!actionType} onOpenChange={() => setActionType(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {actionType === "approve" && "Approve Loan"}
              {actionType === "reject" && "Reject Loan"}
              {actionType === "disburse" && "Disburse Loan"}
            </DialogTitle>
            <DialogDescription>
              {actionType === "approve" && "This will approve the loan for disbursement."}
              {actionType === "reject" && "Please provide a reason for rejecting this loan."}
              {actionType === "disburse" &&
                `This will credit ${formatCurrency(selectedLoan?.loan_amount || 0)} to the member's wallet.`}
            </DialogDescription>
          </DialogHeader>

          {actionType === "reject" && (
            <div className="py-4">
              <Textarea
                placeholder="Enter rejection reason..."
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                rows={3}
              />
            </div>
          )}

          {actionType === "disburse" && selectedLoan && walletBalance < selectedLoan.loan_amount && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-sm text-red-600 flex items-center gap-2">
                <AlertCircle className="w-4 h-4" />
                Insufficient cooperative wallet balance
              </p>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setActionType(null)} disabled={isProcessing}>
              Cancel
            </Button>
            <Button
              onClick={handleLoanAction}
              disabled={
                isProcessing ||
                (actionType === "reject" && !rejectionReason.trim()) ||
                (actionType === "disburse" && walletBalance < (selectedLoan?.loan_amount || 0))
              }
              className={
                actionType === "approve"
                  ? "bg-green-600 hover:bg-green-700"
                  : actionType === "reject"
                    ? "bg-red-600 hover:bg-red-700"
                    : "bg-[#0055E7] hover:bg-[#0055E7]/90"
              }
            >
              {isProcessing ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  {actionType === "approve" && "Approve"}
                  {actionType === "reject" && "Reject"}
                  {actionType === "disburse" && "Disburse"}
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
