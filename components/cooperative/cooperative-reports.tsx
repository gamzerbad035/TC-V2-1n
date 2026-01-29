"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { useToast } from "@/hooks/use-toast"
import Link from "next/link"
import { useState } from "react"
import {
  Users,
  TrendingUp,
  Wallet,
  ArrowUpRight,
  ArrowDownRight,
  Download,
  PiggyBank,
  AlertTriangle,
  Activity,
  FileText,
  Eye,
  Loader2,
  ChevronDown,
} from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

interface Props {
  organization: any
  members: any[]
  loans: any[]
  transactions: any[]
  auditLogs?: any[]
}

export function CooperativeReports({ organization, members, loans, transactions, auditLogs = [] }: Props) {
  const { toast } = useToast()
  const [exportLoading, setExportLoading] = useState<string | null>(null)
  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", minimumFractionDigits: 0 }).format(
      amount,
    )
  }

  const handleExport = async (
    type: "full" | "members" | "loans" | "transactions" | "summary",
    retryCount: number = 0
  ) => {
    setExportLoading(type)
    try {
      const url = type === "full" ? `/api/cooperative/export/report` : `/api/cooperative/export/${type}`

      console.log(`[v0] Initiating ${type} export...`)

      const response = await fetch(url, {
        method: "GET",
        headers: {
          "Accept": "text/csv",
        },
      })

      // Handle HTTP errors with detailed feedback
      if (!response.ok) {
        let errorMessage = `Export failed with status ${response.status}`
        let errorCode = "UNKNOWN"
        let errorDetails = ""

        try {
          const errorData = await response.json()
          errorMessage = errorData.error || errorMessage
          errorCode = errorData.code || errorCode
          errorDetails = errorData.details || ""
          const requestId = errorData.requestId
          
          // Log detailed error for debugging
          console.error(`[v0] Export error [${requestId}]:`, {
            status: response.status,
            code: errorCode,
            message: errorMessage,
            details: errorDetails,
          })

          // Provide specific error messages
          let userMessage = errorMessage
          if (response.status === 401) {
            userMessage = "You are not logged in. Please log in and try again."
          } else if (response.status === 403) {
            userMessage = "You don't have permission to export this data. Only organization admins can export."
          } else if (response.status === 404) {
            userMessage = "Organization not found. Please refresh and try again."
          } else if (response.status === 400 && errorCode === "VALIDATION_ERROR") {
            userMessage = `Data validation failed: ${errorMessage}`
          } else if (response.status === 500 && retryCount < 2) {
            // Retry on server errors (up to 3 attempts total)
            console.log(`[v0] Retrying export (attempt ${retryCount + 2}/3)...`)
            await new Promise((resolve) => setTimeout(resolve, 1000 * (retryCount + 1)))
            return handleExport(type, retryCount + 1)
          }

          throw new Error(userMessage)
        } catch (jsonError) {
          // If JSON parsing fails, use generic message
          if (jsonError instanceof Error && jsonError.message.includes("Unexpected token")) {
            throw new Error(
              `Server error (status ${response.status}). Please try again or contact support.`
            )
          }
          throw jsonError
        }
      }

      // Validate response has content
      if (response.headers.get("content-length") === "0") {
        throw new Error("Export returned empty data. Please try again.")
      }

      // Handle blob errors
      let blob: Blob
      try {
        blob = await response.blob()
      } catch (blobError) {
        console.error("[v0] Failed to create blob:", blobError)
        throw new Error("Failed to download file. The export may have been too large. Try exporting a smaller dataset.")
      }

      // Validate blob is not empty and is correct type
      if (blob.size === 0) {
        throw new Error("Downloaded file is empty. Please try again.")
      }

      if (!blob.type.includes("text") && !blob.type.includes("csv")) {
        console.warn("[v0] Unexpected blob type:", blob.type)
      }

      // Create download link
      const downloadUrl = window.URL.createObjectURL(blob)
      const link = document.createElement("a")

      try {
        // Sanitize filename
        const sanitizedOrgName = organization.name
          .replace(/[/\\:*?"<>|]/g, "_")
          .replace(/\s+/g, "_")
          .substring(0, 200)

        link.href = downloadUrl
        link.download = `${sanitizedOrgName}_${type}-export_${new Date().toISOString().split("T")[0]}.csv`
        document.body.appendChild(link)
        link.click()

        console.log(`[v0] Export download triggered: ${link.download}`)

        toast({
          title: "✓ Export Successful",
          description: `${
            type === "full"
              ? "Full cooperative report"
              : type.charAt(0).toUpperCase() + type.slice(1)
          } exported successfully. Check your downloads.`,
          variant: "default",
        })
      } finally {
        document.body.removeChild(link)
        window.URL.revokeObjectURL(downloadUrl)
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : `Failed to export ${type}`
      console.error(`[v0] Export failed for ${type}:`, error)

      toast({
        title: "✗ Export Failed",
        description: errorMessage,
        variant: "destructive",
      })
    } finally {
      setExportLoading(null)
    }
  }

  // Calculate key metrics
  const totalMembers = members.length
  const activeMembers = members.filter((m) => m.status === "active").length
  const pendingMembers = members.filter((m) => m.status === "pending").length

  const totalLoanAmount = loans.reduce((sum, l) => sum + (Number.parseFloat(l.amount) || 0), 0)
  const activeLoans = loans.filter((l) => l.status === "active")
  const activeLoanAmount = activeLoans.reduce((sum, l) => sum + (Number.parseFloat(l.amount) || 0), 0)
  const paidLoans = loans.filter((l) => l.status === "paid")
  const defaultedLoans = loans.filter((l) => l.status === "defaulted")
  const pendingLoanApprovals = loans.filter((l) => l.status === "pending").length

  const totalDeposits = transactions
    .filter((t) => t.transaction_type === "deposit" && t.status === "completed")
    .reduce((sum, t) => sum + (Number.parseFloat(t.amount) || 0), 0)

  const totalRepayments = transactions
    .filter((t) => t.transaction_type === "loan_repayment" && t.status === "completed")
    .reduce((sum, t) => sum + (Number.parseFloat(t.amount) || 0), 0)

  const totalSavings = members.reduce((sum, m) => sum + (Number.parseFloat(m.account_balance) || 0), 0)

  // Calculate repayment rate
  const totalExpectedRepayments = activeLoans.reduce((sum, l) => {
    const interest = (Number.parseFloat(l.amount) || 0) * ((Number.parseFloat(l.interest_rate) || 0) / 100)
    return sum + (Number.parseFloat(l.amount) || 0) + interest
  }, 0)
  const repaymentRate = totalExpectedRepayments > 0 ? ((totalRepayments / totalExpectedRepayments) * 100).toFixed(1) : 0

  // Monthly trends
  const thisMonth = new Date()
  const thisMonthStart = new Date(thisMonth.getFullYear(), thisMonth.getMonth(), 1)
  const lastMonthStart = new Date(thisMonth.getFullYear(), thisMonth.getMonth() - 1, 1)

  const thisMonthLoans = loans.filter((l) => new Date(l.created_at) >= thisMonthStart).length
  const lastMonthLoans = loans.filter((l) => {
    const d = new Date(l.created_at)
    return d >= lastMonthStart && d < thisMonthStart
  }).length

  const loanGrowth =
    lastMonthLoans > 0
      ? (((thisMonthLoans - lastMonthLoans) / lastMonthLoans) * 100).toFixed(1)
      : thisMonthLoans > 0
        ? 100
        : 0

  // Audit log stats
  const todayActivities = auditLogs.filter((log) => {
    const logDate = new Date(log.created_at).toDateString()
    const today = new Date().toDateString()
    return logDate === today
  }).length

  const uniqueActors = new Set(auditLogs.map((log) => log.actor_name || log.staff_name || "System")).size

  const getActionColor = (action: string) => {
    if (!action) return "bg-gray-100 text-gray-700"
    const actionLower = action.toLowerCase()
    if (actionLower.includes("approve") || actionLower.includes("success"))
      return "bg-emerald-100 text-emerald-700"
    if (actionLower.includes("reject") || actionLower.includes("delete") || actionLower.includes("fail"))
      return "bg-red-100 text-red-700"
    if (actionLower.includes("create") || actionLower.includes("add")) return "bg-blue-100 text-blue-700"
    if (actionLower.includes("update") || actionLower.includes("edit")) return "bg-amber-100 text-amber-700"
    if (actionLower.includes("login")) return "bg-purple-100 text-purple-700"
    return "bg-gray-100 text-gray-700"
  }

  return (
    <Tabs defaultValue="overview" className="space-y-6">
      <div className="flex items-center justify-between">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="loans">Loans</TabsTrigger>
          <TabsTrigger value="members">Members</TabsTrigger>
          <TabsTrigger value="transactions">Transactions</TabsTrigger>
          <TabsTrigger value="activity">
            <Activity className="mr-2 h-4 w-4" />
            Activity Logs
          </TabsTrigger>
        </TabsList>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" disabled={exportLoading !== null}>
              {exportLoading ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Download className="mr-2 h-4 w-4" />
              )}
              Export
              <ChevronDown className="ml-2 h-3 w-3" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuLabel>Export Options</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => handleExport("full")}
              disabled={exportLoading !== null}
              className="cursor-pointer"
            >
              <FileText className="mr-2 h-4 w-4" />
              Full Report
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => handleExport("summary")}
              disabled={exportLoading !== null}
              className="cursor-pointer"
            >
              <FileText className="mr-2 h-4 w-4" />
              Summary Only
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => handleExport("members")}
              disabled={exportLoading !== null}
              className="cursor-pointer"
            >
              <Users className="mr-2 h-4 w-4" />
              Members ({members.length})
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => handleExport("loans")}
              disabled={exportLoading !== null}
              className="cursor-pointer"
            >
              <Wallet className="mr-2 h-4 w-4" />
              Loans ({loans.length})
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => handleExport("transactions")}
              disabled={exportLoading !== null}
              className="cursor-pointer"
            >
              <TrendingUp className="mr-2 h-4 w-4" />
              Transactions ({transactions.length})
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <TabsContent value="overview" className="space-y-6">
        {/* Key Metrics */}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Total Members</CardTitle>
              <Users className="h-5 w-5 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">{totalMembers}</div>
              <p className="text-xs text-muted-foreground">
                {activeMembers} active, {pendingMembers} pending
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Total Savings</CardTitle>
              <PiggyBank className="h-5 w-5 text-green-500" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">{formatCurrency(totalSavings)}</div>
              <p className="text-xs text-muted-foreground">{formatCurrency(totalDeposits)} total deposits</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Active Loans</CardTitle>
              <TrendingUp className="h-5 w-5 text-blue-500" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">{formatCurrency(activeLoanAmount)}</div>
              <div className="flex items-center gap-1 text-xs text-muted-foreground">
                {Number(loanGrowth) >= 0 ? (
                  <ArrowUpRight className="h-3 w-3 text-green-500" />
                ) : (
                  <ArrowDownRight className="h-3 w-3 text-red-500" />
                )}
                <span className={Number(loanGrowth) >= 0 ? "text-green-500" : "text-red-500"}>{loanGrowth}%</span>
                <span>vs last month</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Repayment Rate</CardTitle>
              <Wallet className="h-5 w-5 text-purple-500" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">{repaymentRate}%</div>
              <p className="text-xs text-muted-foreground">{formatCurrency(totalRepayments)} collected</p>
            </CardContent>
          </Card>
        </div>

        {/* Alerts */}
        {(pendingLoanApprovals > 0 || defaultedLoans.length > 0) && (
          <Card className="border-orange-200 bg-orange-50">
            <CardContent className="p-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="h-5 w-5 text-orange-600" />
                <div className="space-y-1">
                  {pendingLoanApprovals > 0 && (
                    <p className="text-sm text-orange-800">
                      {pendingLoanApprovals} loan application(s) pending approval
                    </p>
                  )}
                  {defaultedLoans.length > 0 && (
                    <p className="text-sm text-orange-800">{defaultedLoans.length} loan(s) marked as defaulted</p>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Summary Cards */}
        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Loan Portfolio</CardTitle>
              <CardDescription>Distribution by status</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {["pending", "active", "paid", "defaulted", "rejected"].map((status) => {
                  const count = loans.filter((l) => l.status === status).length
                  const amount = loans
                    .filter((l) => l.status === status)
                    .reduce((sum, l) => sum + (Number.parseFloat(l.amount) || 0), 0)
                  const percentage = loans.length > 0 ? ((count / loans.length) * 100).toFixed(1) : 0
                  return (
                    <div key={status} className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Badge
                          variant={
                            status === "active"
                              ? "default"
                              : status === "paid"
                                ? "outline"
                                : status === "defaulted"
                                  ? "destructive"
                                  : "secondary"
                          }
                        >
                          {status}
                        </Badge>
                        <span className="text-sm text-muted-foreground">
                          {count} loan{count !== 1 ? "s" : ""}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-sm font-medium">{formatCurrency(amount)}</span>
                        <span className="ml-2 text-xs text-muted-foreground">({percentage}%)</span>
                      </div>
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Member Activity</CardTitle>
              <CardDescription>Status distribution</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {["active", "pending", "suspended", "inactive"].map((status) => {
                  const count = members.filter((m) => m.status === status).length
                  const percentage = members.length > 0 ? ((count / members.length) * 100).toFixed(1) : 0
                  return (
                    <div key={status} className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Badge variant={status === "active" ? "default" : "secondary"}>{status}</Badge>
                        <span className="text-sm text-muted-foreground">
                          {count} member{count !== 1 ? "s" : ""}
                        </span>
                      </div>
                      <span className="text-sm font-medium">{percentage}%</span>
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </Card>
        </div>
      </TabsContent>

      <TabsContent value="loans" className="space-y-6">
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground">Total Disbursed</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{formatCurrency(totalLoanAmount)}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground">Outstanding</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-orange-600">{formatCurrency(activeLoanAmount)}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground">Repaid</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-green-600">{formatCurrency(totalRepayments)}</div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Recent Loans</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {loans.slice(0, 10).map((loan) => (
                <div key={loan.id} className="flex items-center justify-between rounded-lg border p-3">
                  <div>
                    <p className="font-medium">{formatCurrency(loan.amount)}</p>
                    <p className="text-xs text-muted-foreground">
                      {loan.duration_months} months @ {loan.interest_rate}%
                    </p>
                  </div>
                  <Badge
                    variant={
                      loan.status === "active"
                        ? "default"
                        : loan.status === "paid"
                          ? "outline"
                          : loan.status === "defaulted"
                            ? "destructive"
                            : "secondary"
                    }
                  >
                    {loan.status}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="members" className="space-y-6">
        <div className="grid gap-4 md:grid-cols-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground">Total Members</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{totalMembers}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground">Active</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-green-600">{activeMembers}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground">Pending</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-orange-600">{pendingMembers}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground">Avg Balance</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {formatCurrency(activeMembers > 0 ? totalSavings / activeMembers : 0)}
              </div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Top Savers</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {members
                .sort((a, b) => (Number(b.account_balance) || 0) - (Number(a.account_balance) || 0))
                .slice(0, 10)
                .map((member, index) => (
                  <div key={member.id} className="flex items-center justify-between rounded-lg border p-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-sm font-medium">
                        {index + 1}
                      </span>
                      <div>
                        <p className="font-medium">{member.full_name}</p>
                        <p className="text-xs text-muted-foreground">{member.member_id}</p>
                      </div>
                    </div>
                    <span className="font-bold text-green-600">{formatCurrency(member.account_balance || 0)}</span>
                  </div>
                ))}
            </div>
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="transactions" className="space-y-6">
        <div className="grid gap-4 md:grid-cols-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground">Deposits</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-green-600">{formatCurrency(totalDeposits)}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground">Repayments</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-blue-600">{formatCurrency(totalRepayments)}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground">Total Transactions</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{transactions.length}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground">Pending</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-orange-600">
                {transactions.filter((t) => t.status === "pending").length}
              </div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Recent Transactions</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {transactions.slice(0, 15).map((tx) => (
                <div key={tx.id} className="flex items-center justify-between rounded-lg border p-3">
                  <div>
                    <Badge variant="outline">{tx.transaction_type.replace("_", " ")}</Badge>
                    <p className="mt-1 text-xs text-muted-foreground">{new Date(tx.created_at).toLocaleDateString()}</p>
                  </div>
                  <div className="text-right">
                    <p
                      className={`font-bold ${tx.transaction_type === "deposit" ? "text-green-600" : "text-blue-600"}`}
                    >
                      {formatCurrency(tx.amount)}
                    </p>
                    <Badge variant={tx.status === "completed" ? "default" : "secondary"} className="text-xs">
                      {tx.status}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="activity" className="space-y-6">
        {/* Activity Stats */}
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground">Total Activities</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{auditLogs.length}</div>
              <p className="text-xs text-muted-foreground mt-1">System-wide actions</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground">Today's Activities</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-blue-600">{todayActivities}</div>
              <p className="text-xs text-muted-foreground mt-1">Actions today</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground">Active Users</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-purple-600">{uniqueActors}</div>
              <p className="text-xs text-muted-foreground mt-1">Unique actors</p>
            </CardContent>
          </Card>
        </div>

        {/* Recent Activity */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <FileText className="h-5 w-5 text-primary" />
                  Recent System Activity
                </CardTitle>
                <CardDescription>Latest 50 actions across the system</CardDescription>
              </div>
              <Button variant="outline" size="sm" asChild>
                <Link href="/auth/cooperative/audit-logs">
                  <Eye className="mr-2 h-4 w-4" />
                  View All Logs
                </Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {auditLogs.length === 0 ? (
              <div className="py-12 text-center">
                <Activity className="mx-auto mb-4 h-12 w-12 text-muted-foreground/50" />
                <p className="text-muted-foreground">No activity logs available</p>
                <p className="mt-1 text-sm text-muted-foreground">System activities will appear here</p>
              </div>
            ) : (
              <div className="space-y-2 max-h-[600px] overflow-y-auto">
                {auditLogs.slice(0, 50).map((log, index) => (
                  <div
                    key={`${log.source}-${log.id}-${index}`}
                    className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 rounded-lg border p-3 hover:bg-muted/50 transition-colors"
                  >
                    <div className="flex-1 space-y-1">
                      <p className="text-sm font-medium text-foreground">
                        {log.action || log.action_description || "System Action"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        by{" "}
                        <span className="font-medium">
                          {log.actor_name || log.staff_name || log.member_name || "System"}
                        </span>
                        {log.target_name && (
                          <span>
                            {" "}
                            on <span className="font-medium">{log.target_name}</span>
                          </span>
                        )}
                      </p>
                      {(log.details || log.description) && (
                        <p className="text-xs text-muted-foreground/80">{log.details || log.description}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className={getActionColor(log.action || log.action_description || "")}>
                        {log.action_type || log.action_category || "action"}
                      </Badge>
                      <span className="whitespace-nowrap text-xs text-muted-foreground">
                        {new Date(log.created_at).toLocaleDateString("en-GB", {
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Activity Breakdown by Type */}
        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Activity by Type</CardTitle>
              <CardDescription>Breakdown of action types</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {["create", "update", "delete", "approve", "reject", "login", "view"].map((type) => {
                  const count = auditLogs.filter(
                    (log) =>
                      log.action_type === type ||
                      (log.action && log.action.toLowerCase().includes(type)) ||
                      log.action_category === type,
                  ).length
                  const percentage = auditLogs.length > 0 ? ((count / auditLogs.length) * 100).toFixed(1) : "0"
                  return (
                    <div key={type} className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="capitalize">
                          {type}
                        </Badge>
                        <span className="text-sm text-muted-foreground">
                          {count} action{count !== 1 ? "s" : ""}
                        </span>
                      </div>
                      <span className="text-sm font-medium">{percentage}%</span>
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Activity by Category</CardTitle>
              <CardDescription>Actions across different modules</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {["member", "loan", "transaction", "settings", "staff", "sms", "report"].map((category) => {
                  const count = auditLogs.filter(
                    (log) =>
                      log.action_category === category ||
                      (log.action && log.action.toLowerCase().includes(category)) ||
                      log.target_type === category,
                  ).length
                  const percentage = auditLogs.length > 0 ? ((count / auditLogs.length) * 100).toFixed(1) : "0"
                  return (
                    <div key={category} className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="capitalize">
                          {category}
                        </Badge>
                        <span className="text-sm text-muted-foreground">
                          {count} action{count !== 1 ? "s" : ""}
                        </span>
                      </div>
                      <span className="text-sm font-medium">{percentage}%</span>
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </Card>
        </div>
      </TabsContent>
    </Tabs>
  )
}
