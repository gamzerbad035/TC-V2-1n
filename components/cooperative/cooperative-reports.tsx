"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Users,
  TrendingUp,
  Wallet,
  ArrowUpRight,
  ArrowDownRight,
  Download,
  PiggyBank,
  AlertTriangle,
} from "lucide-react"

interface Props {
  organization: any
  members: any[]
  loans: any[]
  transactions: any[]
}

export function CooperativeReports({ organization, members, loans, transactions }: Props) {
  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", minimumFractionDigits: 0 }).format(
      amount,
    )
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

  return (
    <Tabs defaultValue="overview" className="space-y-6">
      <div className="flex items-center justify-between">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="loans">Loans</TabsTrigger>
          <TabsTrigger value="members">Members</TabsTrigger>
          <TabsTrigger value="transactions">Transactions</TabsTrigger>
        </TabsList>
        <Button variant="outline" size="sm">
          <Download className="mr-2 h-4 w-4" />
          Export Report
        </Button>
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
    </Tabs>
  )
}
