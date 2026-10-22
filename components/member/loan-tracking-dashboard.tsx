"use client"

import { useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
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
  Circle,
  Clock,
  AlertCircle,
  DollarSign,
  Calendar,
  TrendingUp,
  FileText,
  Download,
  Eye,
  AlertTriangle,
} from "lucide-react"
import { format } from "date-fns"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"

interface Loan {
  id: string
  loan_amount: number
  total_amount: number
  balance: number
  amount_paid: number
  monthly_payment: number
  interest_rate: number
  duration_months: number
  payments_made: number
  status: string
  application_date: string
  approval_date?: string
  disbursement_date?: string
  purpose: string
  loan_type_id: string
  guarantor_name: string
  guarantor_phone: string
  guarantor_approved: boolean
  next_payment_due_date?: string
  days_overdue: number
  overdue_amount: number
}

interface LoanType {
  id: string
  name: string
}

interface LoanTrackingDashboardProps {
  loans: Loan[]
  loanTypes: LoanType[]
  onViewDetails?: (loanId: string) => void
  onMakePayment?: (loanId: string) => void
}

export function LoanTrackingDashboard({ loans, loanTypes, onViewDetails, onMakePayment }: LoanTrackingDashboardProps) {
  const [selectedLoan, setSelectedLoan] = useState<Loan | null>(null)

  const getLoanType = (loanTypeId: string) => {
    return loanTypes.find((lt) => lt.id === loanTypeId)?.name || "Loan"
  }

  const getStatusInfo = (loan: Loan) => {
    switch (loan.status) {
      case "pending":
        return {
          label: "Pending Review",
          variant: "secondary" as const,
          icon: Clock,
          color: "text-yellow-600",
          bgColor: "bg-yellow-50 border-yellow-200",
        }
      case "approved":
        return {
          label: "Approved",
          variant: "default" as const,
          icon: CheckCircle2,
          color: "text-blue-600",
          bgColor: "bg-blue-50 border-blue-200",
        }
      case "disbursed":
        return {
          label: "Active",
          variant: "default" as const,
          icon: TrendingUp,
          color: "text-green-600",
          bgColor: "bg-green-50 border-green-200",
        }
      case "rejected":
        return {
          label: "Rejected",
          variant: "destructive" as const,
          icon: AlertCircle,
          color: "text-red-600",
          bgColor: "bg-red-50 border-red-200",
        }
      case "completed":
        return {
          label: "Cleared",
          variant: "outline" as const,
          icon: CheckCircle2,
          color: "text-emerald-600",
          bgColor: "bg-emerald-50 border-emerald-200",
        }
      default:
        return {
          label: loan.status,
          variant: "secondary" as const,
          icon: Circle,
          color: "text-gray-600",
          bgColor: "bg-gray-50 border-gray-200",
        }
    }
  }

  const getTimelineSteps = (loan: Loan) => {
    const steps = [
      {
        label: "Application Submitted",
        date: loan.application_date,
        completed: true,
        icon: FileText,
      },
      {
        label: "Guarantor Approval",
        date: loan.guarantor_approved ? loan.application_date : null,
        completed: loan.guarantor_approved,
        icon: CheckCircle2,
        pending: !loan.guarantor_approved && loan.status === "pending",
      },
      {
        label: "Committee Review",
        date: loan.approval_date,
        completed: !!loan.approval_date,
        icon: FileText,
        pending: !loan.approval_date && loan.status === "pending" && loan.guarantor_approved,
      },
      {
        label: loan.status === "rejected" ? "Application Rejected" : "Approved",
        date: loan.approval_date,
        completed: !!loan.approval_date,
        icon: loan.status === "rejected" ? AlertCircle : CheckCircle2,
        isRejection: loan.status === "rejected",
      },
      {
        label: "Disbursement",
        date: loan.disbursement_date,
        completed: !!loan.disbursement_date,
        icon: DollarSign,
        pending: loan.status === "approved",
      },
    ]

    return steps.filter((step) => !step.isRejection || loan.status === "rejected")
  }

  const calculateRepaymentPercentage = (loan: Loan) => {
    if (loan.total_amount === 0) return 0
    return Math.round((loan.amount_paid / loan.total_amount) * 100)
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount)
  }

  const TimelineStep = ({
    step,
    isLast,
  }: {
    step: {
      label: string
      date: string | null | undefined
      completed: boolean
      pending?: boolean
      icon: any
      isRejection?: boolean
    }
    isLast: boolean
  }) => {
    const Icon = step.icon

    return (
      <div className="flex gap-4">
        <div className="flex flex-col items-center">
          <div
            className={`w-10 h-10 rounded-full flex items-center justify-center border-2 ${
              step.completed
                ? step.isRejection
                  ? "bg-red-100 border-red-500 text-red-600"
                  : "bg-green-100 border-green-500 text-green-600"
                : step.pending
                ? "bg-yellow-100 border-yellow-500 text-yellow-600 animate-pulse"
                : "bg-gray-100 border-gray-300 text-gray-400"
            }`}
          >
            {step.completed ? (
              <CheckCircle2 className="h-5 w-5" />
            ) : step.pending ? (
              <Clock className="h-5 w-5" />
            ) : (
              <Circle className="h-5 w-5" />
            )}
          </div>
          {!isLast && (
            <div
              className={`w-0.5 h-12 ${
                step.completed ? (step.isRejection ? "bg-red-300" : "bg-green-300") : "bg-gray-200"
              }`}
            />
          )}
        </div>
        <div className="flex-1 pb-8">
          <p className={`font-medium ${step.completed ? "text-foreground" : "text-muted-foreground"}`}>
            {step.label}
          </p>
          {step.date && (
            <p className="text-sm text-muted-foreground">{format(new Date(step.date), "dd MMM yyyy, h:mm a")}</p>
          )}
          {step.pending && <p className="text-sm text-yellow-600 font-medium">In Progress...</p>}
        </div>
      </div>
    )
  }

  const activeLoan = loans.find((l) => l.status === "disbursed")
  const pendingLoans = loans.filter((l) => l.status === "pending")
  const completedLoans = loans.filter((l) => l.status === "completed")

  return (
    <div className="space-y-6">
      {/* Active Loan Summary */}
      {activeLoan && (
        <Card className={getStatusInfo(activeLoan).bgColor}>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Active Loan</CardTitle>
                <CardDescription>{getLoanType(activeLoan.loan_type_id)}</CardDescription>
              </div>
              <Badge variant={getStatusInfo(activeLoan).variant} className="text-sm">
                {getStatusInfo(activeLoan).label}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Overdue Warning */}
            {activeLoan.days_overdue > 0 && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Payment Overdue</AlertTitle>
                <AlertDescription>
                  Your loan payment is {activeLoan.days_overdue} day{activeLoan.days_overdue > 1 ? "s" : ""} overdue.
                  Overdue amount: {formatCurrency(activeLoan.overdue_amount)}
                </AlertDescription>
              </Alert>
            )}

            {/* Loan Amount Summary */}
            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-1">
                <p className="text-sm text-muted-foreground">Total Loan Amount</p>
                <p className="text-2xl font-bold">{formatCurrency(activeLoan.total_amount)}</p>
              </div>
              <div className="space-y-1">
                <p className="text-sm text-muted-foreground">Amount Paid</p>
                <p className="text-2xl font-bold text-green-600">{formatCurrency(activeLoan.amount_paid)}</p>
              </div>
              <div className="space-y-1">
                <p className="text-sm text-muted-foreground">Balance Remaining</p>
                <p className="text-2xl font-bold text-orange-600">{formatCurrency(activeLoan.balance)}</p>
              </div>
            </div>

            {/* Repayment Progress */}
            <div className="space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Repayment Progress</span>
                <span className="font-semibold">{calculateRepaymentPercentage(activeLoan)}%</span>
              </div>
              <Progress value={calculateRepaymentPercentage(activeLoan)} className="h-3" />
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">
                  {activeLoan.payments_made || 0} of {activeLoan.duration_months} payments made
                </span>
                <span className="text-muted-foreground">
                  {(activeLoan.duration_months || 0) - (activeLoan.payments_made || 0)} remaining
                </span>
              </div>
            </div>

            {/* Payment Details */}
            <div className="grid gap-4 md:grid-cols-2 p-4 rounded-lg bg-background border">
              <div className="flex items-start gap-3">
                <Calendar className="h-5 w-5 text-muted-foreground mt-0.5" />
                <div>
                  <p className="text-sm text-muted-foreground">Next Payment Due</p>
                  <p className="font-semibold">
                    {activeLoan.next_payment_due_date
                      ? format(new Date(activeLoan.next_payment_due_date), "dd MMM yyyy")
                      : "N/A"}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <DollarSign className="h-5 w-5 text-muted-foreground mt-0.5" />
                <div>
                  <p className="text-sm text-muted-foreground">Monthly Payment</p>
                  <p className="font-semibold">{formatCurrency(activeLoan.monthly_payment)}</p>
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="flex gap-3">
              <Button
                onClick={() => onMakePayment && onMakePayment(activeLoan.id)}
                className="flex-1"
                size="lg"
              >
                <DollarSign className="h-4 w-4 mr-2" />
                Make Payment
              </Button>
              <Dialog>
                <DialogTrigger asChild>
                  <Button variant="outline" size="lg" onClick={() => setSelectedLoan(activeLoan)}>
                    <Eye className="h-4 w-4 mr-2" />
                    View Details
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
                  <DialogHeader>
                    <DialogTitle>Loan Application Status</DialogTitle>
                    <DialogDescription>Track your loan application progress</DialogDescription>
                  </DialogHeader>
                  {selectedLoan && (
                    <div className="space-y-6">
                      {/* Timeline */}
                      <div>
                        <h4 className="font-semibold mb-4">Application Timeline</h4>
                        <div>
                          {getTimelineSteps(selectedLoan).map((step, index, arr) => (
                            <TimelineStep key={index} step={step} isLast={index === arr.length - 1} />
                          ))}
                        </div>
                      </div>

                      {/* Loan Details */}
                      <div className="space-y-3">
                        <h4 className="font-semibold">Loan Details</h4>
                        <div className="grid gap-2 text-sm">
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Application ID:</span>
                            <span className="font-medium">{selectedLoan.id.slice(0, 8)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Loan Type:</span>
                            <span className="font-medium">{getLoanType(selectedLoan.loan_type_id)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Principal Amount:</span>
                            <span className="font-medium">{formatCurrency(selectedLoan.loan_amount)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Interest Rate:</span>
                            <span className="font-medium">{selectedLoan.interest_rate}% p.a.</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Duration:</span>
                            <span className="font-medium">{selectedLoan.duration_months} months</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Purpose:</span>
                            <span className="font-medium text-right max-w-xs">{selectedLoan.purpose}</span>
                          </div>
                        </div>
                      </div>

                      {/* Guarantor Info */}
                      <div className="space-y-3">
                        <h4 className="font-semibold">Guarantor Information</h4>
                        <div className="grid gap-2 text-sm">
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Name:</span>
                            <span className="font-medium">{selectedLoan.guarantor_name}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Phone:</span>
                            <span className="font-medium">{selectedLoan.guarantor_phone}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Approval Status:</span>
                            <Badge variant={selectedLoan.guarantor_approved ? "default" : "secondary"}>
                              {selectedLoan.guarantor_approved ? "Approved" : "Pending"}
                            </Badge>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </DialogContent>
              </Dialog>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Pending Applications */}
      {pendingLoans.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Pending Applications</CardTitle>
            <CardDescription>Applications awaiting review</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {pendingLoans.map((loan) => {
                const statusInfo = getStatusInfo(loan)
                const Icon = statusInfo.icon

                return (
                  <div key={loan.id} className="flex items-center justify-between p-4 rounded-lg border bg-card">
                    <div className="flex items-center gap-4">
                      <div className={`p-2 rounded-full ${statusInfo.bgColor}`}>
                        <Icon className={`h-5 w-5 ${statusInfo.color}`} />
                      </div>
                      <div>
                        <p className="font-medium">{getLoanType(loan.loan_type_id)}</p>
                        <p className="text-sm text-muted-foreground">
                          Applied: {format(new Date(loan.application_date), "dd MMM yyyy")}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <p className="font-semibold">{formatCurrency(loan.loan_amount)}</p>
                        <Badge variant={statusInfo.variant} className="mt-1">
                          {statusInfo.label}
                        </Badge>
                      </div>
                      <Dialog>
                        <DialogTrigger asChild>
                          <Button variant="ghost" size="sm" onClick={() => setSelectedLoan(loan)}>
                            <Eye className="h-4 w-4" />
                          </Button>
                        </DialogTrigger>
                        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
                          <DialogHeader>
                            <DialogTitle>Loan Application Status</DialogTitle>
                            <DialogDescription>Track your loan application progress</DialogDescription>
                          </DialogHeader>
                          {selectedLoan && (
                            <div className="space-y-6">
                              <div>
                                <h4 className="font-semibold mb-4">Application Timeline</h4>
                                <div>
                                  {getTimelineSteps(selectedLoan).map((step, index, arr) => (
                                    <TimelineStep key={index} step={step} isLast={index === arr.length - 1} />
                                  ))}
                                </div>
                              </div>

                              <div className="space-y-3">
                                <h4 className="font-semibold">Loan Details</h4>
                                <div className="grid gap-2 text-sm">
                                  <div className="flex justify-between">
                                    <span className="text-muted-foreground">Application ID:</span>
                                    <span className="font-medium">{selectedLoan.id.slice(0, 8)}</span>
                                  </div>
                                  <div className="flex justify-between">
                                    <span className="text-muted-foreground">Amount:</span>
                                    <span className="font-medium">{formatCurrency(selectedLoan.loan_amount)}</span>
                                  </div>
                                  <div className="flex justify-between">
                                    <span className="text-muted-foreground">Duration:</span>
                                    <span className="font-medium">{selectedLoan.duration_months} months</span>
                                  </div>
                                </div>
                              </div>
                            </div>
                          )}
                        </DialogContent>
                      </Dialog>
                    </div>
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Loan History */}
      {completedLoans.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Loan History</CardTitle>
            <CardDescription>Your completed loans</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Loan Type</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Duration</TableHead>
                  <TableHead>Disbursed</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {completedLoans.map((loan) => (
                  <TableRow key={loan.id}>
                    <TableCell className="font-medium">{getLoanType(loan.loan_type_id)}</TableCell>
                    <TableCell>{formatCurrency(loan.loan_amount)}</TableCell>
                    <TableCell>{loan.duration_months} months</TableCell>
                    <TableCell>
                      {loan.disbursement_date
                        ? format(new Date(loan.disbursement_date), "dd MMM yyyy")
                        : "N/A"}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200">
                        <CheckCircle2 className="h-3 w-3 mr-1" />
                        Cleared
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* No Loans State */}
      {loans.length === 0 && (
        <Card>
          <CardContent className="pt-12 pb-12 text-center">
            <FileText className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-2">No Loan Applications Yet</h3>
            <p className="text-muted-foreground mb-6">
              Apply for a loan to get started with your financial goals
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

