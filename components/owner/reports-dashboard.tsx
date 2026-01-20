"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Badge } from "@/components/ui/badge"
import { Building2, Users, TrendingUp, Wallet, ArrowUpRight, ArrowDownRight } from "lucide-react"

interface ReportsDashboardProps {
  organizations: any[]
  members: any[]
  loans: any[]
  transactions: any[]
}

export function ReportsDashboard({ organizations, members, loans, transactions }: ReportsDashboardProps) {
  // Calculate statistics
  const totalOrgs = organizations.length
  const activeOrgs = organizations.filter((o) => o.status === "active").length
  const totalMembers = members.length
  const activeMembers = members.filter((m) => m.status === "active").length

  const totalLoanAmount = loans.reduce((sum, l) => sum + (Number.parseFloat(l.amount) || 0), 0)
  const activeLoanAmount = loans
    .filter((l) => l.status === "active")
    .reduce((sum, l) => sum + (Number.parseFloat(l.amount) || 0), 0)
  const pendingLoans = loans.filter((l) => l.status === "pending").length

  const totalDeposits = transactions
    .filter((t) => t.transaction_type === "deposit" && t.status === "completed")
    .reduce((sum, t) => sum + (Number.parseFloat(t.amount) || 0), 0)

  const totalRepayments = transactions
    .filter((t) => t.transaction_type === "loan_repayment" && t.status === "completed")
    .reduce((sum, t) => sum + (Number.parseFloat(t.amount) || 0), 0)

  // Monthly growth calculations
  const thisMonth = new Date()
  const lastMonth = new Date(thisMonth.getFullYear(), thisMonth.getMonth() - 1, 1)

  const thisMonthOrgs = organizations.filter(
    (o) => new Date(o.created_at) >= new Date(thisMonth.getFullYear(), thisMonth.getMonth(), 1),
  ).length
  const lastMonthOrgs = organizations.filter((o) => {
    const d = new Date(o.created_at)
    return d >= lastMonth && d < new Date(thisMonth.getFullYear(), thisMonth.getMonth(), 1)
  }).length

  const orgGrowth =
    lastMonthOrgs > 0
      ? (((thisMonthOrgs - lastMonthOrgs) / lastMonthOrgs) * 100).toFixed(1)
      : thisMonthOrgs > 0
        ? 100
        : 0

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", minimumFractionDigits: 0 }).format(
      amount,
    )
  }

  return (
    <Tabs defaultValue="overview" className="space-y-6">
      <TabsList>
        <TabsTrigger value="overview">Overview</TabsTrigger>
        <TabsTrigger value="cooperatives">Cooperatives</TabsTrigger>
        <TabsTrigger value="loans">Loans</TabsTrigger>
        <TabsTrigger value="transactions">Transactions</TabsTrigger>
      </TabsList>

      <TabsContent value="overview" className="space-y-6">
        {/* Key Metrics */}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Total Cooperatives</CardTitle>
              <Building2 className="h-5 w-5 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">{totalOrgs}</div>
              <div className="flex items-center gap-1 text-xs text-muted-foreground">
                {Number(orgGrowth) >= 0 ? (
                  <ArrowUpRight className="h-3 w-3 text-green-500" />
                ) : (
                  <ArrowDownRight className="h-3 w-3 text-red-500" />
                )}
                <span className={Number(orgGrowth) >= 0 ? "text-green-500" : "text-red-500"}>{orgGrowth}%</span>
                <span>vs last month</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Total Members</CardTitle>
              <Users className="h-5 w-5 text-blue-500" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">{totalMembers}</div>
              <p className="text-xs text-muted-foreground">{activeMembers} active members</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Total Loans</CardTitle>
              <TrendingUp className="h-5 w-5 text-green-500" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">{formatCurrency(totalLoanAmount)}</div>
              <p className="text-xs text-muted-foreground">{formatCurrency(activeLoanAmount)} active</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Total Deposits</CardTitle>
              <Wallet className="h-5 w-5 text-purple-500" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">{formatCurrency(totalDeposits)}</div>
              <p className="text-xs text-muted-foreground">{formatCurrency(totalRepayments)} repayments</p>
            </CardContent>
          </Card>
        </div>

        {/* Status Breakdown */}
        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Cooperative Status</CardTitle>
              <CardDescription>Distribution by status</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {["active", "pending", "suspended", "paused", "rejected"].map((status) => {
                  const count = organizations.filter((o) => o.status === status).length
                  const percentage = totalOrgs > 0 ? ((count / totalOrgs) * 100).toFixed(1) : 0
                  return (
                    <div key={status} className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Badge variant={status === "active" ? "default" : "secondary"}>{status}</Badge>
                        <span className="text-sm text-muted-foreground">{count} cooperatives</span>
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
              <CardTitle>Loan Status</CardTitle>
              <CardDescription>Distribution by status</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {["pending", "active", "paid", "defaulted", "rejected"].map((status) => {
                  const count = loans.filter((l) => l.status === status).length
                  const amount = loans
                    .filter((l) => l.status === status)
                    .reduce((sum, l) => sum + (Number.parseFloat(l.amount) || 0), 0)
                  return (
                    <div key={status} className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Badge variant={status === "active" ? "default" : status === "paid" ? "outline" : "secondary"}>
                          {status}
                        </Badge>
                        <span className="text-sm text-muted-foreground">{count} loans</span>
                      </div>
                      <span className="text-sm font-medium">{formatCurrency(amount)}</span>
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </Card>
        </div>
      </TabsContent>

      <TabsContent value="cooperatives" className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Top Cooperatives by Members</CardTitle>
            <CardDescription>Cooperatives with the most active members</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {organizations
                .map((org) => ({
                  ...org,
                  memberCount: members.filter((m) => m.organization_id === org.id).length,
                }))
                .sort((a, b) => b.memberCount - a.memberCount)
                .slice(0, 10)
                .map((org, index) => (
                  <div key={org.id} className="flex items-center justify-between rounded-lg border p-4">
                    <div className="flex items-center gap-3">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-sm font-medium">
                        {index + 1}
                      </span>
                      <div>
                        <p className="font-medium">{org.name}</p>
                        <p className="text-sm text-muted-foreground">{org.email}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-bold">{org.memberCount}</p>
                      <p className="text-xs text-muted-foreground">members</p>
                    </div>
                  </div>
                ))}
            </div>
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="loans" className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Loan Portfolio Summary</CardTitle>
            <CardDescription>Overview of all loans across cooperatives</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-3">
              <div className="rounded-lg border p-4">
                <p className="text-sm text-muted-foreground">Total Disbursed</p>
                <p className="text-2xl font-bold">{formatCurrency(totalLoanAmount)}</p>
              </div>
              <div className="rounded-lg border p-4">
                <p className="text-sm text-muted-foreground">Active Outstanding</p>
                <p className="text-2xl font-bold text-orange-600">{formatCurrency(activeLoanAmount)}</p>
              </div>
              <div className="rounded-lg border p-4">
                <p className="text-sm text-muted-foreground">Total Repaid</p>
                <p className="text-2xl font-bold text-green-600">{formatCurrency(totalRepayments)}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="transactions" className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Transaction Summary</CardTitle>
            <CardDescription>All platform transactions</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-lg border p-4">
                <p className="text-sm text-muted-foreground">Deposits</p>
                <p className="text-2xl font-bold text-green-600">{formatCurrency(totalDeposits)}</p>
                <p className="text-xs text-muted-foreground">
                  {transactions.filter((t) => t.transaction_type === "deposit").length} transactions
                </p>
              </div>
              <div className="rounded-lg border p-4">
                <p className="text-sm text-muted-foreground">Loan Repayments</p>
                <p className="text-2xl font-bold text-blue-600">{formatCurrency(totalRepayments)}</p>
                <p className="text-xs text-muted-foreground">
                  {transactions.filter((t) => t.transaction_type === "loan_repayment").length} transactions
                </p>
              </div>
              <div className="rounded-lg border p-4">
                <p className="text-sm text-muted-foreground">Service Payments</p>
                <p className="text-2xl font-bold text-purple-600">
                  {formatCurrency(
                    transactions
                      .filter((t) => t.transaction_type === "service_payment" && t.status === "completed")
                      .reduce((sum, t) => sum + (Number.parseFloat(t.amount) || 0), 0),
                  )}
                </p>
              </div>
              <div className="rounded-lg border p-4">
                <p className="text-sm text-muted-foreground">Pending</p>
                <p className="text-2xl font-bold text-orange-600">
                  {transactions.filter((t) => t.status === "pending").length}
                </p>
                <p className="text-xs text-muted-foreground">transactions</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </TabsContent>
    </Tabs>
  )
}
