"use client"

import { useEffect, useState, useRef } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { useToast } from "@/hooks/use-toast"
import { 
  CheckCircle2, 
  XCircle, 
  Clock, 
  AlertTriangle, 
  DollarSign, 
  Users, 
  TrendingUp,
  Calendar,
  Wallet,
  ArrowDownCircle,
  RefreshCw
} from "lucide-react"

type Loan = {
  id: string
  member_id: string
  loan_amount: number
  outstanding_balance: number
  next_payment_date: string | null
  payment_due_date: string | null
  status: string
  created_at: string
  members: {
    full_name: string
    email: string
    phone: string
  }
  loan_types: {
    name: string
  }
  paystack_account_number?: string
}

type Member = {
  id: string
  full_name: string
  member_id: string
  email: string
  phone: string
  status: string
  loans: Array<{
    id: string
    loan_amount: number
    outstanding_balance: number
    status: string
    payment_due_date: string | null
  }>
  service_applications: Array<{
    id: string
    service_name: string
    amount: number
    status: string
  }>
}

type WalletData = {
  id: string
  balance: number
  total_deposits: number
  total_withdrawals: number
}

export function EnhancedLoanOfficerDashboard() {
  const repaymentRequests = useRef<Record<string, string>>({})
  const [loans, setLoans] = useState<Loan[]>([])
  const [members, setMembers] = useState<Member[]>([])
  const [coopWallet, setCoopWallet] = useState<WalletData | null>(null)
  const [stats, setStats] = useState({
    pendingLoans: 0,
    activeLoans: 0,
    overduePayments: 0,
    totalDisbursed: 0,
  })
  const [loading, setLoading] = useState(true)
  const [selectedLoan, setSelectedLoan] = useState<Loan | null>(null)
  const [actionType, setActionType] = useState<"approve" | "reject" | "disburse" | null>(null)
  const [notes, setNotes] = useState("")
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const { toast } = useToast()

  useEffect(() => {
    fetchData()
  }, [])

  const fetchData = async () => {
    try {
      const [loansRes, membersRes, walletRes] = await Promise.all([
        fetch("/api/staff/loans", { credentials: "include" }),
        fetch("/api/staff/members-with-obligations", { credentials: "include" }),
        fetch("/api/staff/cooperative-wallet", { credentials: "include" }),
      ])

      if (loansRes.ok) {
        const loansData = await loansRes.json()
        setLoans(loansData.loans || [])
        setStats(loansData.stats || stats)
      }

      if (membersRes.ok) {
        const membersData = await membersRes.json()
        setMembers(membersData.members || [])
      }

      if (walletRes.ok) {
        const walletData = await walletRes.json()
        setCoopWallet(walletData.wallet)
      }
    } catch (error) {
      console.error("[v0] Error fetching data:", error)
      toast({
        title: "Error",
        description: "Failed to load dashboard data",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const handleAction = async () => {
    if (!selectedLoan || !actionType) return

    setLoading(true)
    try {
      const endpoint = actionType === "disburse" 
        ? `/api/loans/${selectedLoan.id}/disburse`
        : `/api/loans/${selectedLoan.id}/${actionType}`

      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ remarks: notes, rejection_reason: notes }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || `Failed to ${actionType} loan`)
      }

      toast({
        title: "Success",
        description: `Loan ${actionType}d successfully`,
      })

      setIsDialogOpen(false)
      setNotes("")
      fetchData()
    } catch (error) {
      console.error("[v0] Action error:", error)
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Action failed",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const processRepayment = async (loanId: string) => {
    setLoading(true)
    try {
      const response = await fetch(`/api/staff/process-repayment/${loanId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId: repaymentRequests.current[loanId] ||= crypto.randomUUID() }),
        credentials: "include",
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || "Failed to process repayment")
      }

      delete repaymentRequests.current[loanId]
      toast({
        title: "Success",
        description: data.message || "Repayment processed successfully",
      })

      fetchData()
    } catch (error) {
      console.error("[v0] Repayment error:", error)
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to process repayment",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const isDueOrOverdue = (dueDate: string | null) => {
    if (!dueDate) return false
    const due = new Date(dueDate)
    const now = new Date()
    return due <= now
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
    }).format(amount)
  }

  const formatDate = (dateString: string | null) => {
    if (!dateString) return "N/A"
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    })
  }

  if (loading && loans.length === 0) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center">
          <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-2" />
          <p>Loading dashboard...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Stats Overview */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Pending Loans</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.pendingLoans}</div>
            <p className="text-xs text-muted-foreground">Awaiting approval</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Loans</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.activeLoans}</div>
            <p className="text-xs text-muted-foreground">Currently disbursed</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Overdue Payments</CardTitle>
            <AlertTriangle className="h-4 w-4 text-red-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">{stats.overduePayments}</div>
            <p className="text-xs text-muted-foreground">Require attention</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Cooperative Wallet</CardTitle>
            <Wallet className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(coopWallet?.balance || 0)}</div>
            <p className="text-xs text-muted-foreground">Available for disbursement</p>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="pending" className="w-full">
        <TabsList>
          <TabsTrigger value="pending">Pending Approval</TabsTrigger>
          <TabsTrigger value="approved">Approved</TabsTrigger>
          <TabsTrigger value="active">Active Loans</TabsTrigger>
          <TabsTrigger value="members">Member Obligations</TabsTrigger>
        </TabsList>

        <TabsContent value="pending" className="space-y-4">
          {loans.filter((l) => l.status === "pending").length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12">
                <CheckCircle2 className="w-12 h-12 text-green-500 mb-4" />
                <p className="text-lg font-medium">No pending loan applications</p>
                <p className="text-sm text-muted-foreground">All loans have been reviewed</p>
              </CardContent>
            </Card>
          ) : (
            loans
              .filter((l) => l.status === "pending")
              .map((loan) => (
                <Card key={loan.id}>
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div>
                        <CardTitle>{loan.members?.full_name}</CardTitle>
                        <CardDescription>
                          {loan.loan_types?.name} • Applied {formatDate(loan.created_at)}
                        </CardDescription>
                      </div>
                      <Badge variant="outline">Pending</Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <p className="text-sm text-muted-foreground">Loan Amount</p>
                        <p className="text-lg font-semibold">{formatCurrency(loan.loan_amount)}</p>
                      </div>
                      <div>
                        <p className="text-sm text-muted-foreground">Contact</p>
                        <p className="text-sm">{loan.members?.phone}</p>
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setSelectedLoan(loan)
                          setActionType("reject")
                          setIsDialogOpen(true)
                        }}
                        className="flex-1"
                      >
                        <XCircle className="w-4 h-4 mr-1" />
                        Reject
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => {
                          setSelectedLoan(loan)
                          setActionType("approve")
                          setIsDialogOpen(true)
                        }}
                        className="flex-1"
                      >
                        <CheckCircle2 className="w-4 h-4 mr-1" />
                        Approve
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))
          )}
        </TabsContent>

        <TabsContent value="approved" className="space-y-4">
          {loans.filter((l) => l.status === "approved").length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12">
                <DollarSign className="w-12 h-12 text-blue-500 mb-4" />
                <p className="text-lg font-medium">No approved loans waiting for disbursement</p>
              </CardContent>
            </Card>
          ) : (
            loans
              .filter((l) => l.status === "approved")
              .map((loan) => (
                <Card key={loan.id}>
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div>
                        <CardTitle>{loan.members?.full_name}</CardTitle>
                        <CardDescription>{loan.loan_types?.name}</CardDescription>
                      </div>
                      <Badge className="bg-green-600">Approved</Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <p className="text-sm text-muted-foreground">Disbursement Amount</p>
                        <p className="text-lg font-semibold">{formatCurrency(loan.loan_amount)}</p>
                      </div>
                      {loan.paystack_account_number && (
                        <div>
                          <p className="text-sm text-muted-foreground">Paystack Account</p>
                          <p className="text-sm font-mono">{loan.paystack_account_number}</p>
                        </div>
                      )}
                    </div>

                    <Button
                      size="sm"
                      onClick={() => {
                        setSelectedLoan(loan)
                        setActionType("disburse")
                        setIsDialogOpen(true)
                      }}
                      className="w-full bg-green-600 hover:bg-green-700"
                    >
                      <ArrowDownCircle className="w-4 h-4 mr-1" />
                      Disburse Funds
                    </Button>
                  </CardContent>
                </Card>
              ))
          )}
        </TabsContent>

        <TabsContent value="active" className="space-y-4">
          {loans.filter((l) => l.status === "disbursed" || l.status === "active").length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12">
                <Users className="w-12 h-12 text-gray-400 mb-4" />
                <p className="text-lg font-medium">No active loans</p>
              </CardContent>
            </Card>
          ) : (
            loans
              .filter((l) => l.status === "disbursed" || l.status === "active")
              .map((loan) => {
                const isOverdue = isDueOrOverdue(loan.payment_due_date)
                return (
                  <Card key={loan.id} className={isOverdue ? "border-red-500" : ""}>
                    <CardHeader>
                      <div className="flex items-start justify-between">
                        <div>
                          <CardTitle>{loan.members?.full_name}</CardTitle>
                          <CardDescription>{loan.loan_types?.name}</CardDescription>
                        </div>
                        {isOverdue && (
                          <Badge variant="destructive" className="animate-pulse">
                            Overdue
                          </Badge>
                        )}
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="grid grid-cols-3 gap-4">
                        <div>
                          <p className="text-sm text-muted-foreground">Original Amount</p>
                          <p className="text-sm font-semibold">{formatCurrency(loan.loan_amount)}</p>
                        </div>
                        <div>
                          <p className="text-sm text-muted-foreground">Outstanding</p>
                          <p className="text-sm font-semibold text-red-600">
                            {formatCurrency(loan.outstanding_balance)}
                          </p>
                        </div>
                        <div>
                          <p className="text-sm text-muted-foreground">Next Payment</p>
                          <p className={`text-sm font-semibold ${isOverdue ? "text-red-600" : ""}`}>
                            {formatDate(loan.payment_due_date)}
                          </p>
                        </div>
                      </div>

                      {isOverdue && (
                        <Alert variant="destructive">
                          <AlertTriangle className="h-4 w-4" />
                          <AlertTitle>Payment Overdue</AlertTitle>
                          <AlertDescription>
                            This loan payment is overdue. Click below to attempt automatic deduction from member's wallet.
                          </AlertDescription>
                        </Alert>
                      )}

                      <Button
                        size="sm"
                        onClick={() => processRepayment(loan.id)}
                        disabled={loading}
                        variant={isOverdue ? "destructive" : "outline"}
                        className="w-full"
                      >
                        <RefreshCw className="w-4 h-4 mr-1" />
                        Process Repayment
                      </Button>
                    </CardContent>
                  </Card>
                )
              })
          )}
        </TabsContent>

        <TabsContent value="members" className="space-y-4">
          {members.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12">
                <Users className="w-12 h-12 text-gray-400 mb-4" />
                <p className="text-lg font-medium">No members with active obligations</p>
              </CardContent>
            </Card>
          ) : (
            members.map((member) => {
              const hasOverdue = member.loans.some((l) => isDueOrOverdue(l.payment_due_date))
              return (
                <Card key={member.id} className={hasOverdue ? "border-red-500" : ""}>
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div>
                        <CardTitle>{member.full_name}</CardTitle>
                        <CardDescription>
                          ID: {member.member_id} • {member.email}
                        </CardDescription>
                      </div>
                      <Badge variant={member.status === "approved" ? "default" : "secondary"}>
                        {member.status}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {member.loans.length > 0 && (
                      <div>
                        <p className="text-sm font-medium mb-2">Active Loans</p>
                        <div className="space-y-2">
                          {member.loans.map((loan) => {
                            const isLoanOverdue = isDueOrOverdue(loan.payment_due_date)
                            return (
                              <div
                                key={loan.id}
                                className={`p-3 rounded-lg border ${isLoanOverdue ? "border-red-500 bg-red-50" : "bg-muted"}`}
                              >
                                <div className="flex justify-between items-start">
                                  <div>
                                    <p className="text-sm font-medium">
                                      {formatCurrency(loan.loan_amount)}
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                      Outstanding: {formatCurrency(loan.outstanding_balance)}
                                    </p>
                                  </div>
                                  <div className="text-right">
                                    <p className={`text-xs ${isLoanOverdue ? "text-red-600 font-semibold" : "text-muted-foreground"}`}>
                                      Due: {formatDate(loan.payment_due_date)}
                                    </p>
                                    {isLoanOverdue && (
                                      <Badge variant="destructive" className="text-xs mt-1">
                                        OVERDUE
                                      </Badge>
                                    )}
                                  </div>
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    )}

                    {member.service_applications.length > 0 && (
                      <div>
                        <p className="text-sm font-medium mb-2">Service Applications</p>
                        <div className="space-y-2">
                          {member.service_applications.map((service) => (
                            <div key={service.id} className="p-3 rounded-lg bg-muted">
                              <div className="flex justify-between items-center">
                                <div>
                                  <p className="text-sm font-medium">{service.service_name}</p>
                                  <p className="text-xs text-muted-foreground">
                                    {formatCurrency(service.amount)}
                                  </p>
                                </div>
                                <Badge variant="outline">{service.status}</Badge>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )
            })
          )}
        </TabsContent>
      </Tabs>

      {/* Action Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {actionType === "approve"
                ? "Approve Loan"
                : actionType === "reject"
                  ? "Reject Loan"
                  : "Disburse Loan"}
            </DialogTitle>
            <DialogDescription>
              {actionType === "approve" &&
                "Confirm loan approval. The loan will be ready for disbursement."}
              {actionType === "reject" && "Provide a reason for rejecting this loan application."}
              {actionType === "disburse" &&
                "Confirm disbursement of funds from cooperative wallet to member."}
            </DialogDescription>
          </DialogHeader>

          {selectedLoan && (
            <div className="space-y-4">
              <div className="p-4 bg-muted rounded-lg">
                <p className="text-sm text-muted-foreground">Member</p>
                <p className="font-medium">{selectedLoan.members?.full_name}</p>
                <p className="text-sm text-muted-foreground mt-2">Amount</p>
                <p className="text-lg font-bold">{formatCurrency(selectedLoan.loan_amount)}</p>
              </div>

              <div className="space-y-2">
                <Label>{actionType === "reject" ? "Rejection Reason *" : "Notes (Optional)"}</Label>
                <Textarea
                  placeholder={
                    actionType === "reject"
                      ? "Explain why this loan is being rejected..."
                      : "Add any notes or remarks..."
                  }
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={3}
                />
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleAction}
              disabled={loading || (actionType === "reject" && !notes.trim())}
              variant={actionType === "reject" ? "destructive" : "default"}
            >
              {loading ? "Processing..." : `Confirm ${actionType}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

