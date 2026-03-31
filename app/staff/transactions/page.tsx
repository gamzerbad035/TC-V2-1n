import { redirect } from "next/navigation"
import { getStaffSession } from "@/lib/staff-auth"
import { createAdminClient } from "@/lib/supabase/server"
import { StaffNav } from "@/components/staff/staff-nav"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ArrowUpRight, ArrowDownLeft, ArrowLeftRight, Wallet } from "lucide-react"

export const dynamic = "force-dynamic"

export default async function StaffTransactionsPage() {
  const session = await getStaffSession()

  if (!session) {
    redirect("/staff/login")
  }

  const adminClient = createAdminClient()

  // Get transactions
  const { data: transactions } = await adminClient
    .from("transactions")
    .select(`
      *,
      members (full_name, member_id)
    `)
    .eq("organization_id", session.organizationId)
    .order("created_at", { ascending: false })
    .limit(100)

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
    }).format(amount || 0)
  }

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString("en-NG", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    })
  }

  const getTransactionIcon = (type: string) => {
    switch (type) {
      case "deposit":
      case "credit":
        return <ArrowDownLeft className="h-4 w-4 text-green-600" />
      case "withdrawal":
      case "debit":
        return <ArrowUpRight className="h-4 w-4 text-red-600" />
      case "transfer":
        return <ArrowLeftRight className="h-4 w-4 text-blue-600" />
      default:
        return <Wallet className="h-4 w-4 text-gray-600" />
    }
  }

  const getTransactionBadge = (type: string) => {
    switch (type) {
      case "deposit":
      case "credit":
        return <Badge className="bg-green-100 text-green-800">Credit</Badge>
      case "withdrawal":
      case "debit":
        return <Badge className="bg-red-100 text-red-800">Debit</Badge>
      case "transfer":
        return <Badge className="bg-blue-100 text-blue-800">Transfer</Badge>
      case "loan_disbursement":
        return <Badge className="bg-purple-100 text-purple-800">Loan</Badge>
      case "repayment":
        return <Badge className="bg-emerald-100 text-emerald-800">Repayment</Badge>
      default:
        return <Badge variant="outline">{type}</Badge>
    }
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "completed":
      case "success":
        return <Badge className="bg-green-100 text-green-800">Completed</Badge>
      case "pending":
        return <Badge className="bg-yellow-100 text-yellow-800">Pending</Badge>
      case "failed":
        return <Badge className="bg-red-100 text-red-800">Failed</Badge>
      default:
        return <Badge variant="outline">{status}</Badge>
    }
  }

  // Calculate totals
  const totalDeposits =
    transactions
      ?.filter((t) => t.transaction_type === "deposit" || t.transaction_type === "credit")
      .reduce((sum, t) => sum + (t.amount || 0), 0) || 0

  const totalWithdrawals =
    transactions
      ?.filter((t) => t.transaction_type === "withdrawal" || t.transaction_type === "debit")
      .reduce((sum, t) => sum + (t.amount || 0), 0) || 0

  return (
    <div className="min-h-screen bg-gray-50">
      <StaffNav
        staffName={session.fullName}
        staffEmail={session.email}
        staffRole={session.role}
        organizationName={session.organizationName}
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-gray-900">Transactions</h1>
          <p className="text-gray-600 mt-1">View all transaction history</p>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-gray-600">Total Transactions</CardTitle>
              <Wallet className="h-5 w-5 text-blue-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{transactions?.length || 0}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-gray-600">Total Credits</CardTitle>
              <ArrowDownLeft className="h-5 w-5 text-green-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-green-600">{formatCurrency(totalDeposits)}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-gray-600">Total Debits</CardTitle>
              <ArrowUpRight className="h-5 w-5 text-red-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-red-600">{formatCurrency(totalWithdrawals)}</div>
            </CardContent>
          </Card>
        </div>

        {/* Transactions Table */}
        <Card>
          <CardHeader>
            <CardTitle>Transaction History</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead>Member</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Balance After</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {transactions?.map((transaction) => (
                    <TableRow key={transaction.id}>
                      <TableCell className="text-sm text-gray-600">{formatDate(transaction.created_at)}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          {getTransactionIcon(transaction.transaction_type)}
                          {getTransactionBadge(transaction.transaction_type)}
                        </div>
                      </TableCell>
                      <TableCell className="max-w-[200px] truncate">{transaction.description || "-"}</TableCell>
                      <TableCell>
                        {transaction.members ? (
                          <div>
                            <p className="font-medium">{transaction.members.full_name}</p>
                            <p className="text-xs text-gray-500">{transaction.members.member_id}</p>
                          </div>
                        ) : (
                          <span className="text-gray-400">Cooperative</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <span
                          className={`font-semibold ${
                            transaction.transaction_type === "deposit" || transaction.transaction_type === "credit"
                              ? "text-green-600"
                              : "text-red-600"
                          }`}
                        >
                          {transaction.transaction_type === "deposit" || transaction.transaction_type === "credit"
                            ? "+"
                            : "-"}
                          {formatCurrency(transaction.amount)}
                        </span>
                      </TableCell>
                      <TableCell className="font-medium">{formatCurrency(transaction.balance_after || 0)}</TableCell>
                      <TableCell>{getStatusBadge(transaction.status)}</TableCell>
                    </TableRow>
                  ))}
                  {(!transactions || transactions.length === 0) && (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-8 text-gray-500">
                        No transactions found
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  )
}
