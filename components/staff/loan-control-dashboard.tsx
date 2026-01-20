"use client"

import type React from "react"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { toast } from "sonner"
import {
  Clock,
  CheckCircle,
  XCircle,
  Wallet,
  Search,
  Banknote,
  FileText,
  RefreshCw,
  AlertCircle,
  User,
  Phone,
  Mail,
  MapPin,
  Calendar,
  Building,
  Eye,
  ArrowRight,
  TrendingUp,
  Loader2,
} from "lucide-react"

interface Member {
  id: string
  full_name: string
  email: string
  phone: string
  member_id: string
  status: string
  address?: string
  occupation?: string
  date_of_birth?: string
  virtual_account_number?: string
  virtual_account_bank?: string
  bank_account_number?: string
  bank_account_name?: string
  bank_code?: string
}

interface LoanType {
  id: string
  name: string
  code?: string
  interest_rate: number
  interest_type?: string
}

interface Service {
  id: string
  service_name: string
  price: number
  description?: string
}

interface Loan {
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
  approved_at?: string
  disbursed_at?: string
  due_date?: string
  rejection_reason?: string
  member: Member | null
  loanType: LoanType | null
}

interface ServiceApplication {
  id: string
  member_id: string
  service_id: string
  status: string
  notes: string
  application_date: string
  created_at: string
  approved_at?: string
  rejection_reason?: string
  member: Member | null
  service: Service | null
}

interface Props {
  loans: Loan[]
  serviceApplications: ServiceApplication[]
  walletBalance: number
  totalDisbursed: number
  totalRepaid: number
  organizationId: string
  staffName: string
  staffRole: string
}

export function LoanControlDashboard({
  loans,
  serviceApplications,
  walletBalance,
  totalDisbursed,
  totalRepaid,
  organizationId,
  staffName,
  staffRole,
}: Props) {
  const router = useRouter()
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedLoan, setSelectedLoan] = useState<Loan | null>(null)
  const [selectedService, setSelectedService] = useState<ServiceApplication | null>(null)
  const [viewMemberSheet, setViewMemberSheet] = useState(false)
  const [actionDialog, setActionDialog] = useState<"approve" | "reject" | "disburse" | null>(null)
  const [rejectionReason, setRejectionReason] = useState("")
  const [isProcessing, setIsProcessing] = useState(false)

  // Categorize loans
  const pendingLoans = loans.filter((l) => l.status === "pending")
  const approvedLoans = loans.filter((l) => l.status === "approved")
  const disbursedLoans = loans.filter((l) => l.status === "disbursed" || l.status === "active")
  const rejectedLoans = loans.filter((l) => l.status === "rejected")
  const pendingServices = serviceApplications.filter((s) => s.status === "pending")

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
    if (!selectedLoan || !actionDialog) return

    setIsProcessing(true)

    try {
      const response = await fetch(`/api/loans/${selectedLoan.id}/${actionDialog}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          approverName: staffName,
          staffRole: staffRole,
          rejectionReason: rejectionReason,
          rejection_reason: rejectionReason,
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || `Failed to ${actionDialog} loan`)
      }

      toast.success(
        actionDialog === "approve"
          ? "Loan approved! Ready for disbursement."
          : actionDialog === "disburse"
            ? "Loan disbursed successfully! Funds credited to member wallet."
            : "Loan rejected.",
      )

      setSelectedLoan(null)
      setActionDialog(null)
      setRejectionReason("")
      setViewMemberSheet(false)
      router.refresh()
    } catch (error: unknown) {
      const errorMessage = error instanceof Error ? error.message : "An error occurred"
      toast.error(errorMessage)
    } finally {
      setIsProcessing(false)
    }
  }

  const handleServiceAction = async (action: "approve" | "reject") => {
    if (!selectedService) return

    setIsProcessing(true)

    try {
      const response = await fetch(`/api/services/${selectedService.id}/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          approverName: staffName,
          rejection_reason: rejectionReason,
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || `Failed to ${action} service application`)
      }

      toast.success(`Service application ${action}d successfully`)
      setSelectedService(null)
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

    const icons: Record<string, React.ReactNode> = {
      pending: <Clock className="w-3 h-3 mr-1" />,
      approved: <CheckCircle className="w-3 h-3 mr-1" />,
      disbursed: <Banknote className="w-3 h-3 mr-1" />,
      active: <Banknote className="w-3 h-3 mr-1" />,
      rejected: <XCircle className="w-3 h-3 mr-1" />,
    }

    return (
      <Badge variant="outline" className={styles[status] || ""}>
        {icons[status]}
        {status.charAt(0).toUpperCase() + status.slice(1)}
      </Badge>
    )
  }

  const filterBySearch = <T extends { member: Member | null }>(items: T[]): T[] => {
    if (!searchQuery) return items
    const query = searchQuery.toLowerCase()
    return items.filter(
      (item) =>
        item.member?.full_name?.toLowerCase().includes(query) ||
        item.member?.member_id?.toLowerCase().includes(query) ||
        item.member?.email?.toLowerCase().includes(query) ||
        item.member?.phone?.includes(query),
    )
  }

  const openLoanDetails = (loan: Loan) => {
    setSelectedLoan(loan)
    setViewMemberSheet(true)
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Loan Control Center</h1>
          <p className="text-gray-600">Review, approve, and disburse loan applications</p>
        </div>
        <Button variant="outline" onClick={() => router.refresh()}>
          <RefreshCw className="w-4 h-4 mr-2" />
          Refresh
        </Button>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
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

        <Card className="bg-gradient-to-br from-orange-50 to-orange-100 border-orange-200">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-orange-700">Services</p>
                <p className="text-2xl font-bold text-orange-900">{pendingServices.length}</p>
              </div>
              <FileText className="w-8 h-8 text-orange-500" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-[#000080]/5 to-[#000080]/10 border-[#000080]/20">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-[#000080]">Wallet</p>
                <p className="text-lg font-bold text-[#000080]">{formatCurrency(walletBalance)}</p>
              </div>
              <Wallet className="w-8 h-8 text-[#000080]" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-purple-50 to-purple-100 border-purple-200">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-purple-700">Repaid</p>
                <p className="text-lg font-bold text-purple-900">{formatCurrency(totalRepaid)}</p>
              </div>
              <TrendingUp className="w-8 h-8 text-purple-500" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <Input
          placeholder="Search by member name, ID, email, or phone..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-10"
        />
      </div>

      {/* Empty State */}
      {loans.length === 0 && serviceApplications.length === 0 && (
        <Card className="border-dashed border-2">
          <CardContent className="p-12 text-center">
            <AlertCircle className="w-16 h-16 mx-auto mb-4 text-gray-300" />
            <h3 className="text-xl font-semibold text-gray-700 mb-2">No Applications Yet</h3>
            <p className="text-gray-500 max-w-md mx-auto">
              When members apply for loans or services, they will appear here for review. Ensure loan types and services
              are configured for members to apply.
            </p>
          </CardContent>
        </Card>
      )}

      {/* Tabs */}
      {(loans.length > 0 || serviceApplications.length > 0) && (
        <Tabs defaultValue="pending" className="space-y-4">
          <TabsList className="grid w-full grid-cols-5">
            <TabsTrigger value="pending" className="relative">
              Pending
              {pendingLoans.length > 0 && (
                <span className="ml-1 bg-yellow-500 text-white text-xs px-1.5 py-0.5 rounded-full">
                  {pendingLoans.length}
                </span>
              )}
            </TabsTrigger>
            <TabsTrigger value="approved">
              Ready
              {approvedLoans.length > 0 && (
                <span className="ml-1 bg-blue-500 text-white text-xs px-1.5 py-0.5 rounded-full">
                  {approvedLoans.length}
                </span>
              )}
            </TabsTrigger>
            <TabsTrigger value="disbursed">Disbursed</TabsTrigger>
            <TabsTrigger value="services">
              Services
              {pendingServices.length > 0 && (
                <span className="ml-1 bg-orange-500 text-white text-xs px-1.5 py-0.5 rounded-full">
                  {pendingServices.length}
                </span>
              )}
            </TabsTrigger>
            <TabsTrigger value="rejected">Rejected</TabsTrigger>
          </TabsList>

          {/* Pending Loans Tab */}
          <TabsContent value="pending" className="space-y-4">
            {filterBySearch(pendingLoans).length === 0 ? (
              <Card>
                <CardContent className="p-8 text-center">
                  <Clock className="w-12 h-12 mx-auto mb-2 text-gray-300" />
                  <p className="text-gray-500">No pending loan applications</p>
                </CardContent>
              </Card>
            ) : (
              filterBySearch(pendingLoans).map((loan) => (
                <Card key={loan.id} className="hover:shadow-md transition-shadow">
                  <CardContent className="p-4">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="flex items-start gap-4 flex-1">
                        <div className="w-12 h-12 rounded-full bg-[#000080]/10 flex items-center justify-center flex-shrink-0">
                          <User className="w-6 h-6 text-[#000080]" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            {getStatusBadge(loan.status)}
                            {loan.loanType && <Badge variant="secondary">{loan.loanType.name}</Badge>}
                          </div>
                          <h3 className="font-semibold text-gray-900 mt-1">
                            {loan.member?.full_name || "Unknown Member"}
                          </h3>
                          <div className="flex items-center gap-4 text-sm text-gray-500 mt-1">
                            <span>{loan.member?.member_id || "N/A"}</span>
                            {loan.member?.phone && (
                              <span className="flex items-center gap-1">
                                <Phone className="w-3 h-3" />
                                {loan.member.phone}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-6">
                        <div className="text-right">
                          <p className="text-2xl font-bold text-[#000080]">{formatCurrency(loan.loan_amount)}</p>
                          <p className="text-sm text-gray-500">
                            {loan.duration_months} months @ {loan.interest_rate}%
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <Button variant="outline" size="sm" onClick={() => openLoanDetails(loan)}>
                            <Eye className="w-4 h-4 mr-1" />
                            View
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-green-600 border-green-600 hover:bg-green-50 bg-transparent"
                            onClick={() => {
                              setSelectedLoan(loan)
                              setActionDialog("approve")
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
                              setActionDialog("reject")
                            }}
                          >
                            <XCircle className="w-4 h-4 mr-1" />
                            Reject
                          </Button>
                        </div>
                      </div>
                    </div>

                    {loan.purpose && (
                      <div className="mt-3 pt-3 border-t">
                        <p className="text-sm text-gray-600">
                          <span className="font-medium">Purpose:</span> {loan.purpose}
                        </p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))
            )}
          </TabsContent>

          {/* Approved (Ready to Disburse) Tab */}
          <TabsContent value="approved" className="space-y-4">
            {filterBySearch(approvedLoans).length === 0 ? (
              <Card>
                <CardContent className="p-8 text-center">
                  <CheckCircle className="w-12 h-12 mx-auto mb-2 text-gray-300" />
                  <p className="text-gray-500">No loans ready for disbursement</p>
                </CardContent>
              </Card>
            ) : (
              filterBySearch(approvedLoans).map((loan) => (
                <Card key={loan.id} className="hover:shadow-md transition-shadow border-l-4 border-l-blue-500">
                  <CardContent className="p-4">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="flex items-start gap-4 flex-1">
                        <div className="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
                          <User className="w-6 h-6 text-blue-600" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            {getStatusBadge(loan.status)}
                            {loan.loanType && <Badge variant="secondary">{loan.loanType.name}</Badge>}
                          </div>
                          <h3 className="font-semibold text-gray-900 mt-1">
                            {loan.member?.full_name || "Unknown Member"}
                          </h3>
                          <p className="text-sm text-gray-500">Approved on {formatDate(loan.approved_at)}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-6">
                        <div className="text-right">
                          <p className="text-2xl font-bold text-[#000080]">{formatCurrency(loan.loan_amount)}</p>
                          <p className="text-sm text-gray-500">
                            Total: {formatCurrency(loan.total_amount || loan.loan_amount)}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <Button variant="outline" size="sm" onClick={() => openLoanDetails(loan)}>
                            <Eye className="w-4 h-4 mr-1" />
                            View
                          </Button>
                          <Button
                            size="sm"
                            className="bg-[#000080] hover:bg-[#000080]/90"
                            onClick={() => {
                              setSelectedLoan(loan)
                              setActionDialog("disburse")
                            }}
                            disabled={walletBalance < loan.loan_amount}
                          >
                            <Banknote className="w-4 h-4 mr-1" />
                            Disburse
                          </Button>
                        </div>
                      </div>
                    </div>

                    {loan.member?.virtual_account_number && (
                      <div className="mt-3 p-3 bg-[#000080]/5 rounded-lg border border-[#000080]/10">
                        <p className="text-xs font-medium text-[#000080] mb-1">
                          Member Virtual Account (funds will be credited here)
                        </p>
                        <div className="flex items-center gap-4">
                          <span className="font-mono text-sm font-semibold">{loan.member.virtual_account_number}</span>
                          <span className="text-xs text-gray-600">{loan.member.virtual_account_bank}</span>
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))
            )}
          </TabsContent>

          {/* Disbursed Tab */}
          <TabsContent value="disbursed" className="space-y-4">
            {filterBySearch(disbursedLoans).length === 0 ? (
              <Card>
                <CardContent className="p-8 text-center">
                  <Banknote className="w-12 h-12 mx-auto mb-2 text-gray-300" />
                  <p className="text-gray-500">No disbursed loans yet</p>
                </CardContent>
              </Card>
            ) : (
              filterBySearch(disbursedLoans).map((loan) => (
                <Card key={loan.id} className="hover:shadow-md transition-shadow">
                  <CardContent className="p-4">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="flex items-start gap-4 flex-1">
                        <div className="w-12 h-12 rounded-full bg-green-100 flex items-center justify-center flex-shrink-0">
                          <User className="w-6 h-6 text-green-600" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            {getStatusBadge(loan.status)}
                            {loan.loanType && <Badge variant="secondary">{loan.loanType.name}</Badge>}
                          </div>
                          <h3 className="font-semibold text-gray-900 mt-1">
                            {loan.member?.full_name || "Unknown Member"}
                          </h3>
                          <p className="text-sm text-gray-500">
                            Disbursed on {formatDate(loan.disbursed_at)}
                            {loan.due_date && ` • Due: ${formatDate(loan.due_date)}`}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-6">
                        <div className="text-right">
                          <p className="text-lg font-bold text-gray-900">{formatCurrency(loan.loan_amount)}</p>
                          <div className="flex items-center gap-2 text-sm">
                            <span className="text-green-600">Paid: {formatCurrency(loan.amount_paid || 0)}</span>
                            <span className="text-gray-400">|</span>
                            <span className="text-red-600">
                              Balance: {formatCurrency(loan.balance || loan.total_amount || 0)}
                            </span>
                          </div>
                        </div>
                        <Button variant="outline" size="sm" onClick={() => openLoanDetails(loan)}>
                          <Eye className="w-4 h-4 mr-1" />
                          Details
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </TabsContent>

          {/* Services Tab */}
          <TabsContent value="services" className="space-y-4">
            {filterBySearch(pendingServices).length === 0 ? (
              <Card>
                <CardContent className="p-8 text-center">
                  <FileText className="w-12 h-12 mx-auto mb-2 text-gray-300" />
                  <p className="text-gray-500">No pending service applications</p>
                </CardContent>
              </Card>
            ) : (
              filterBySearch(pendingServices).map((app) => (
                <Card key={app.id} className="hover:shadow-md transition-shadow">
                  <CardContent className="p-4">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="flex items-start gap-4 flex-1">
                        <div className="w-12 h-12 rounded-full bg-orange-100 flex items-center justify-center flex-shrink-0">
                          <FileText className="w-6 h-6 text-orange-600" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            {getStatusBadge(app.status)}
                            {app.service && (
                              <Badge variant="secondary" className="bg-orange-50 text-orange-700">
                                {app.service.service_name}
                              </Badge>
                            )}
                          </div>
                          <h3 className="font-semibold text-gray-900 mt-1">
                            {app.member?.full_name || "Unknown Member"}
                          </h3>
                          <p className="text-sm text-gray-500">
                            Applied on {formatDate(app.application_date || app.created_at)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-6">
                        <div className="text-right">
                          <p className="text-xl font-bold text-[#000080]">{formatCurrency(app.service?.price || 0)}</p>
                        </div>

                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-green-600 border-green-600 hover:bg-green-50 bg-transparent"
                            onClick={() => {
                              setSelectedService(app)
                              handleServiceAction("approve")
                            }}
                            disabled={isProcessing}
                          >
                            <CheckCircle className="w-4 h-4 mr-1" />
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-red-600 border-red-600 hover:bg-red-50 bg-transparent"
                            onClick={() => setSelectedService(app)}
                          >
                            <XCircle className="w-4 h-4 mr-1" />
                            Reject
                          </Button>
                        </div>
                      </div>
                    </div>

                    {app.notes && (
                      <div className="mt-3 pt-3 border-t">
                        <p className="text-sm text-gray-600">
                          <span className="font-medium">Notes:</span> {app.notes}
                        </p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))
            )}
          </TabsContent>

          {/* Rejected Tab */}
          <TabsContent value="rejected" className="space-y-4">
            {filterBySearch(rejectedLoans).length === 0 ? (
              <Card>
                <CardContent className="p-8 text-center">
                  <XCircle className="w-12 h-12 mx-auto mb-2 text-gray-300" />
                  <p className="text-gray-500">No rejected loans</p>
                </CardContent>
              </Card>
            ) : (
              filterBySearch(rejectedLoans).map((loan) => (
                <Card key={loan.id} className="hover:shadow-md transition-shadow border-l-4 border-l-red-500">
                  <CardContent className="p-4">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="flex items-start gap-4 flex-1">
                        <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center flex-shrink-0">
                          <User className="w-6 h-6 text-red-600" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            {getStatusBadge(loan.status)}
                            {loan.loanType && <Badge variant="secondary">{loan.loanType.name}</Badge>}
                          </div>
                          <h3 className="font-semibold text-gray-900 mt-1">
                            {loan.member?.full_name || "Unknown Member"}
                          </h3>
                        </div>
                      </div>

                      <div className="text-right">
                        <p className="text-lg font-bold text-gray-500 line-through">
                          {formatCurrency(loan.loan_amount)}
                        </p>
                      </div>
                    </div>

                    {loan.rejection_reason && (
                      <div className="mt-3 p-3 bg-red-50 rounded-lg border border-red-200">
                        <p className="text-xs font-medium text-red-700 mb-1">Rejection Reason</p>
                        <p className="text-sm text-red-600">{loan.rejection_reason}</p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))
            )}
          </TabsContent>
        </Tabs>
      )}

      {/* Member Details Sheet */}
      <Sheet open={viewMemberSheet} onOpenChange={setViewMemberSheet}>
        <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Loan Application Details</SheetTitle>
            <SheetDescription>Review member profile and loan details</SheetDescription>
          </SheetHeader>

          {selectedLoan && (
            <div className="mt-6 space-y-6">
              {/* Loan Summary */}
              <Card className="bg-[#000080]/5 border-[#000080]/20">
                <CardHeader className="pb-2">
                  <CardTitle className="text-lg text-[#000080]">Loan Summary</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-gray-600">Amount Requested</span>
                    <span className="font-bold">{formatCurrency(selectedLoan.loan_amount)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Interest Rate</span>
                    <span className="font-medium">{selectedLoan.interest_rate}%</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Duration</span>
                    <span className="font-medium">{selectedLoan.duration_months} months</span>
                  </div>
                  {selectedLoan.monthly_payment > 0 && (
                    <div className="flex justify-between">
                      <span className="text-gray-600">Monthly Payment</span>
                      <span className="font-medium">{formatCurrency(selectedLoan.monthly_payment)}</span>
                    </div>
                  )}
                  {selectedLoan.total_amount > 0 && (
                    <div className="flex justify-between pt-2 border-t">
                      <span className="text-gray-600 font-medium">Total Repayment</span>
                      <span className="font-bold text-[#000080]">{formatCurrency(selectedLoan.total_amount)}</span>
                    </div>
                  )}
                  {selectedLoan.purpose && (
                    <>
                      <Separator />
                      <div>
                        <span className="text-gray-600 text-sm">Purpose</span>
                        <p className="font-medium mt-1">{selectedLoan.purpose}</p>
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>

              {/* Member Profile */}
              {selectedLoan.member && (
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-lg">Member Profile</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center gap-3">
                      <div className="w-14 h-14 rounded-full bg-[#000080]/10 flex items-center justify-center">
                        <User className="w-7 h-7 text-[#000080]" />
                      </div>
                      <div>
                        <h3 className="font-semibold text-lg">{selectedLoan.member.full_name}</h3>
                        <p className="text-sm text-gray-500">{selectedLoan.member.member_id}</p>
                        <Badge
                          variant={
                            selectedLoan.member.status === "approved" || selectedLoan.member.status === "active"
                              ? "default"
                              : "secondary"
                          }
                        >
                          {selectedLoan.member.status}
                        </Badge>
                      </div>
                    </div>

                    <Separator />

                    <div className="grid gap-3">
                      {selectedLoan.member.email && (
                        <div className="flex items-center gap-3">
                          <Mail className="w-4 h-4 text-gray-400" />
                          <span className="text-sm">{selectedLoan.member.email}</span>
                        </div>
                      )}
                      {selectedLoan.member.phone && (
                        <div className="flex items-center gap-3">
                          <Phone className="w-4 h-4 text-gray-400" />
                          <span className="text-sm">{selectedLoan.member.phone}</span>
                        </div>
                      )}
                      {selectedLoan.member.address && (
                        <div className="flex items-center gap-3">
                          <MapPin className="w-4 h-4 text-gray-400" />
                          <span className="text-sm">{selectedLoan.member.address}</span>
                        </div>
                      )}
                      {selectedLoan.member.occupation && (
                        <div className="flex items-center gap-3">
                          <Building className="w-4 h-4 text-gray-400" />
                          <span className="text-sm">{selectedLoan.member.occupation}</span>
                        </div>
                      )}
                      {selectedLoan.member.date_of_birth && (
                        <div className="flex items-center gap-3">
                          <Calendar className="w-4 h-4 text-gray-400" />
                          <span className="text-sm">{formatDate(selectedLoan.member.date_of_birth)}</span>
                        </div>
                      )}
                    </div>

                    {/* Bank Account Info */}
                    {(selectedLoan.member.virtual_account_number || selectedLoan.member.bank_account_number) && (
                      <>
                        <Separator />
                        <div className="space-y-2">
                          <Label className="text-xs text-gray-500">Disbursement Account</Label>
                          {selectedLoan.member.virtual_account_number ? (
                            <div className="p-3 bg-[#000080]/5 rounded-lg">
                              <p className="font-mono font-semibold">{selectedLoan.member.virtual_account_number}</p>
                              <p className="text-sm text-gray-600">{selectedLoan.member.virtual_account_bank}</p>
                              <Badge variant="outline" className="mt-1 text-xs">
                                Virtual Account
                              </Badge>
                            </div>
                          ) : selectedLoan.member.bank_account_number ? (
                            <div className="p-3 bg-gray-50 rounded-lg">
                              <p className="font-semibold">{selectedLoan.member.bank_account_name}</p>
                              <p className="font-mono">{selectedLoan.member.bank_account_number}</p>
                            </div>
                          ) : null}
                        </div>
                      </>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* Action Buttons */}
              {selectedLoan.status === "pending" && (
                <div className="flex gap-3">
                  <Button className="flex-1 bg-green-600 hover:bg-green-700" onClick={() => setActionDialog("approve")}>
                    <CheckCircle className="w-4 h-4 mr-2" />
                    Approve Loan
                  </Button>
                  <Button
                    variant="outline"
                    className="flex-1 text-red-600 border-red-600 hover:bg-red-50 bg-transparent"
                    onClick={() => setActionDialog("reject")}
                  >
                    <XCircle className="w-4 h-4 mr-2" />
                    Reject
                  </Button>
                </div>
              )}

              {selectedLoan.status === "approved" && (
                <Button
                  className="w-full bg-[#000080] hover:bg-[#000080]/90"
                  onClick={() => setActionDialog("disburse")}
                  disabled={walletBalance < selectedLoan.loan_amount}
                >
                  <Banknote className="w-4 h-4 mr-2" />
                  Disburse {formatCurrency(selectedLoan.loan_amount)}
                  <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              )}
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* Action Dialog */}
      <Dialog open={!!actionDialog} onOpenChange={() => setActionDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {actionDialog === "approve" && "Approve Loan Application"}
              {actionDialog === "reject" && "Reject Loan Application"}
              {actionDialog === "disburse" && "Disburse Loan"}
            </DialogTitle>
            <DialogDescription>
              {actionDialog === "approve" && "This will approve the loan for disbursement."}
              {actionDialog === "reject" && "Please provide a reason for rejecting this loan."}
              {actionDialog === "disburse" &&
                `This will credit ${formatCurrency(selectedLoan?.loan_amount || 0)} to the member's wallet.`}
            </DialogDescription>
          </DialogHeader>

          {actionDialog === "reject" && (
            <div className="py-4">
              <Label htmlFor="reason">Rejection Reason</Label>
              <Textarea
                id="reason"
                placeholder="Enter reason for rejecting..."
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                className="mt-2"
                rows={3}
              />
            </div>
          )}

          {actionDialog === "disburse" && selectedLoan && (
            <div className="py-4 space-y-4">
              <div className="p-4 bg-[#000080]/5 rounded-lg">
                <div className="flex justify-between mb-2">
                  <span className="text-gray-600">Loan Amount</span>
                  <span className="font-bold">{formatCurrency(selectedLoan.loan_amount)}</span>
                </div>
                <div className="flex justify-between mb-2">
                  <span className="text-gray-600">Cooperative Wallet</span>
                  <span className="font-medium">{formatCurrency(walletBalance)}</span>
                </div>
                <Separator className="my-2" />
                <div className="flex justify-between">
                  <span className="text-gray-600">After Disbursement</span>
                  <span
                    className={`font-bold ${walletBalance - selectedLoan.loan_amount < 0 ? "text-red-600" : "text-green-600"}`}
                  >
                    {formatCurrency(walletBalance - selectedLoan.loan_amount)}
                  </span>
                </div>
              </div>

              {walletBalance < selectedLoan.loan_amount && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
                  <p className="text-sm text-red-600 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4" />
                    Insufficient cooperative wallet balance
                  </p>
                </div>
              )}
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setActionDialog(null)} disabled={isProcessing}>
              Cancel
            </Button>
            <Button
              onClick={handleLoanAction}
              disabled={
                isProcessing ||
                (actionDialog === "reject" && !rejectionReason.trim()) ||
                (actionDialog === "disburse" && walletBalance < (selectedLoan?.loan_amount || 0))
              }
              className={
                actionDialog === "approve"
                  ? "bg-green-600 hover:bg-green-700"
                  : actionDialog === "reject"
                    ? "bg-red-600 hover:bg-red-700"
                    : "bg-[#000080] hover:bg-[#000080]/90"
              }
            >
              {isProcessing ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  {actionDialog === "approve" && "Approve Loan"}
                  {actionDialog === "reject" && "Reject Loan"}
                  {actionDialog === "disburse" && "Confirm Disbursement"}
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Service Rejection Dialog */}
      <Dialog open={!!selectedService && !isProcessing} onOpenChange={() => setSelectedService(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Service Application</DialogTitle>
            <DialogDescription>Please provide a reason for rejecting this service application.</DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <Label htmlFor="service-reason">Rejection Reason</Label>
            <Textarea
              id="service-reason"
              placeholder="Enter reason for rejecting..."
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              className="mt-2"
              rows={3}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSelectedService(null)}>
              Cancel
            </Button>
            <Button
              onClick={() => handleServiceAction("reject")}
              disabled={!rejectionReason.trim()}
              className="bg-red-600 hover:bg-red-700"
            >
              Reject Application
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
