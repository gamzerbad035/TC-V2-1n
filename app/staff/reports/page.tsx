import { redirect } from "next/navigation"
import { getStaffSession } from "@/lib/staff-auth"
import { createAdminClient } from "@/lib/supabase/admin"
import { StaffNav } from "@/components/staff/staff-nav"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  FileText,
  Download,
  Calendar,
  TrendingUp,
  TrendingDown,
  DollarSign,
  Users,
  FileCheck,
  PieChart,
  BarChart3,
} from "lucide-react"

export default async function StaffReportsPage() {
  console.log("[v0] === Reports Page Loading ===")

  const session = await getStaffSession()

  if (!session) {
    console.log("[v0] No session found, redirecting to /staff/login")
    redirect("/staff/login")
  }

  console.log("[v0] Session found:", { email: session.email, role: session.role, orgId: session.organizationId })

  // Only auditors and admins can access this page
  if (session.role !== "auditor" && session.role !== "admin") {
    console.log("[v0] Unauthorized role, redirecting to dashboard")
    redirect("/staff/dashboard")
  }

  const adminClient = createAdminClient()

  const { data: org, error: orgError } = await adminClient
    .from("organizations")
    .select("name")
    .eq("id", session.organizationId)
    .single()

  if (orgError) {
    console.error("[v0] Error fetching organization:", orgError)
  }

  console.log("[v0] Organization:", org?.name || session.organizationName)
  console.log("[v0] Fetching reports data for organization:", session.organizationId)

  // Fetch financial data for reports
  const { data: transactions, error: txError } = await adminClient
    .from("transactions")
    .select("*")
    .eq("organization_id", session.organizationId)
    .order("created_at", { ascending: false })

  const { data: loans, error: loansError } = await adminClient
    .from("loans")
    .select("*")
    .eq("organization_id", session.organizationId)

  const { data: members, error: membersError } = await adminClient
    .from("members")
    .select("id, status")
    .eq("organization_id", session.organizationId)

  if (txError) console.error("[v0] Error fetching transactions:", txError)
  if (loansError) console.error("[v0] Error fetching loans:", loansError)
  if (membersError) console.error("[v0] Error fetching members:", membersError)

  console.log(
    "[v0] Reports data fetched - Transactions:",
    transactions?.length || 0,
    "Loans:",
    loans?.length || 0,
    "Members:",
    members?.length || 0,
  )

  // Calculate report data
  const totalCredits =
    transactions?.filter((t) => t.transaction_type === "credit").reduce((sum, t) => sum + Number(t.amount || 0), 0) || 0
  const totalDebits =
    transactions?.filter((t) => t.transaction_type === "debit").reduce((sum, t) => sum + Number(t.amount || 0), 0) || 0
  const netBalance = totalCredits - totalDebits

  const totalLoans = loans?.length || 0
  const pendingLoans = loans?.filter((l) => l.status === "pending").length || 0
  const approvedLoans = loans?.filter((l) => l.status === "approved" || l.status === "disbursed").length || 0
  const totalLoanAmount = loans?.reduce((sum, l) => sum + Number(l.amount || 0), 0) || 0
  const disbursedAmount =
    loans?.filter((l) => l.status === "disbursed").reduce((sum, l) => sum + Number(l.amount || 0), 0) || 0

  const totalMembers = members?.length || 0
  const activeMembers = members?.filter((m) => m.status === "active").length || 0

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
    }).format(amount || 0)
  }

  const currentMonth = new Date().toLocaleDateString("en-NG", { month: "long", year: "numeric" })

  const organizationName = org?.name || session.organizationName || "Organization"

  return (
    <div className="min-h-screen bg-gray-50">
      <StaffNav
        staffName={session.fullName}
        staffEmail={session.email}
        staffRole={session.role}
        organizationName={organizationName}
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Compliance Reports</h1>
            <p className="text-gray-600 mt-1">Generate and review financial compliance reports</p>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="flex items-center gap-1">
              <Calendar className="h-3 w-3" />
              {currentMonth}
            </Badge>
          </div>
        </div>

        {/* Financial Summary */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-gray-600">Total Income</CardTitle>
              <TrendingUp className="h-5 w-5 text-[#000080]" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-[#000080]">{formatCurrency(totalCredits)}</div>
              <p className="text-xs text-gray-500 mt-1">All deposits & contributions</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-gray-600">Total Expenses</CardTitle>
              <TrendingDown className="h-5 w-5 text-red-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-red-600">{formatCurrency(totalDebits)}</div>
              <p className="text-xs text-gray-500 mt-1">All withdrawals & disbursements</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-gray-600">Net Position</CardTitle>
              <DollarSign className="h-5 w-5 text-blue-600" />
            </CardHeader>
            <CardContent>
              <div className={`text-2xl font-bold ${netBalance >= 0 ? "text-[#000080]" : "text-red-600"}`}>
                {formatCurrency(netBalance)}
              </div>
              <p className="text-xs text-gray-500 mt-1">Current financial position</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-gray-600">Active Members</CardTitle>
              <Users className="h-5 w-5 text-purple-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-gray-900">
                {activeMembers} / {totalMembers}
              </div>
              <p className="text-xs text-gray-500 mt-1">Member participation rate</p>
            </CardContent>
          </Card>
        </div>

        {/* Report Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          {/* Loan Portfolio Report */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <PieChart className="h-5 w-5 text-blue-600" />
                    Loan Portfolio Summary
                  </CardTitle>
                  <CardDescription>Overview of loan activities</CardDescription>
                </div>
                <Button variant="outline" size="sm">
                  <Download className="h-4 w-4 mr-2" />
                  Export
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div className="flex items-center justify-between py-3 border-b">
                  <span className="text-gray-600">Total Loan Applications</span>
                  <span className="font-semibold">{totalLoans}</span>
                </div>
                <div className="flex items-center justify-between py-3 border-b">
                  <span className="text-gray-600">Pending Applications</span>
                  <Badge variant="secondary" className="bg-amber-100 text-amber-700">
                    {pendingLoans}
                  </Badge>
                </div>
                <div className="flex items-center justify-between py-3 border-b">
                  <span className="text-gray-600">Approved Loans</span>
                  <Badge variant="secondary" className="bg-[#000080]/10 text-[#000080]">
                    {approvedLoans}
                  </Badge>
                </div>
                <div className="flex items-center justify-between py-3 border-b">
                  <span className="text-gray-600">Total Loan Value</span>
                  <span className="font-semibold text-blue-600">{formatCurrency(totalLoanAmount)}</span>
                </div>
                <div className="flex items-center justify-between py-3">
                  <span className="text-gray-600">Disbursed Amount</span>
                  <span className="font-semibold text-[#000080]">{formatCurrency(disbursedAmount)}</span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Transaction Summary Report */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <BarChart3 className="h-5 w-5 text-purple-600" />
                    Transaction Summary
                  </CardTitle>
                  <CardDescription>Financial transaction overview</CardDescription>
                </div>
                <Button variant="outline" size="sm">
                  <Download className="h-4 w-4 mr-2" />
                  Export
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div className="flex items-center justify-between py-3 border-b">
                  <span className="text-gray-600">Total Transactions</span>
                  <span className="font-semibold">{transactions?.length || 0}</span>
                </div>
                <div className="flex items-center justify-between py-3 border-b">
                  <span className="text-gray-600">Credit Transactions</span>
                  <span className="font-semibold text-emerald-600">
                    {transactions?.filter((t) => t.transaction_type === "credit").length || 0}
                  </span>
                </div>
                <div className="flex items-center justify-between py-3 border-b">
                  <span className="text-gray-600">Debit Transactions</span>
                  <span className="font-semibold text-red-600">
                    {transactions?.filter((t) => t.transaction_type === "debit").length || 0}
                  </span>
                </div>
                <div className="flex items-center justify-between py-3 border-b">
                  <span className="text-gray-600">Total Volume</span>
                  <span className="font-semibold">{formatCurrency(totalCredits + totalDebits)}</span>
                </div>
                <div className="flex items-center justify-between py-3">
                  <span className="text-gray-600">Average Transaction</span>
                  <span className="font-semibold">
                    {formatCurrency(transactions?.length ? (totalCredits + totalDebits) / transactions.length : 0)}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Generate Reports Section */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-gray-600" />
              Generate Reports
            </CardTitle>
            <CardDescription>Download detailed compliance and financial reports</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <Button variant="outline" className="h-auto py-4 flex flex-col items-center gap-2 bg-transparent">
                <FileCheck className="h-6 w-6 text-emerald-600" />
                <span>Monthly Statement</span>
                <span className="text-xs text-gray-500">PDF Format</span>
              </Button>
              <Button variant="outline" className="h-auto py-4 flex flex-col items-center gap-2 bg-transparent">
                <BarChart3 className="h-6 w-6 text-blue-600" />
                <span>Transaction Report</span>
                <span className="text-xs text-gray-500">Excel Format</span>
              </Button>
              <Button variant="outline" className="h-auto py-4 flex flex-col items-center gap-2 bg-transparent">
                <PieChart className="h-6 w-6 text-purple-600" />
                <span>Loan Portfolio</span>
                <span className="text-xs text-gray-500">PDF Format</span>
              </Button>
              <Button variant="outline" className="h-auto py-4 flex flex-col items-center gap-2 bg-transparent">
                <Users className="h-6 w-6 text-amber-600" />
                <span>Member Report</span>
                <span className="text-xs text-gray-500">Excel Format</span>
              </Button>
              <Button variant="outline" className="h-auto py-4 flex flex-col items-center gap-2 bg-transparent">
                <FileText className="h-6 w-6 text-red-600" />
                <span>Audit Trail</span>
                <span className="text-xs text-gray-500">PDF Format</span>
              </Button>
              <Button variant="outline" className="h-auto py-4 flex flex-col items-center gap-2 bg-transparent">
                <DollarSign className="h-6 w-6 text-teal-600" />
                <span>Financial Summary</span>
                <span className="text-xs text-gray-500">PDF Format</span>
              </Button>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  )
}
