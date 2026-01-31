import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { CooperativeNav } from "@/components/cooperative/cooperative-nav"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { ArrowDownLeft, ArrowUpRight, Search, Wallet, TrendingUp } from "lucide-react"

export default async function CooperativeDepositsPage() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/auth/login")

  const { data: orgAdmin } = await supabase
    .from("organization_admins")
    .select("organization_id")
    .eq("user_id", user.id)
    .maybeSingle()

  let organizationId = orgAdmin?.organization_id

  if (!organizationId) {
    const { data: coopUser } = await supabase
      .from("cooperative_users")
      .select("organization_id")
      .eq("user_id", user.id)
      .in("role", ["admin", "cooperative_admin"])
      .maybeSingle()

    organizationId = coopUser?.organization_id
  }

  if (!organizationId) redirect("/auth/login")

  const { data: organization } = await supabase.from("organizations").select("*").eq("id", organizationId).single()

  if (!organization) redirect("/auth/login")

  // Get all transactions for this organization
  const { data: transactions } = await supabase
    .from("transactions")
    .select("*, members(full_name, email, member_id)")
    .eq("organization_id", organization.id)
    .order("created_at", { ascending: false })
    .limit(100)

  // Get total deposits and withdrawals
  const { data: depositStats } = await supabase
    .from("transactions")
    .select("amount")
    .eq("organization_id", organization.id)
    .eq("transaction_type", "deposit")
    .eq("status", "completed")

  const { data: withdrawalStats } = await supabase
    .from("transactions")
    .select("amount")
    .eq("organization_id", organization.id)
    .in("transaction_type", ["withdrawal", "loan_repayment", "service_payment"])
    .eq("status", "completed")

  const totalDeposits = depositStats?.reduce((sum, tx) => sum + Number(tx.amount), 0) || 0
  const totalWithdrawals = withdrawalStats?.reduce((sum, tx) => sum + Number(tx.amount), 0) || 0

  // Get total wallet balances
  const { data: walletStats } = await supabase
    .from("member_wallets")
    .select("balance")
    .eq("organization_id", organization.id)

  const totalBalance = walletStats?.reduce((sum, w) => sum + Number(w.balance), 0) || 0

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
    }).format(amount)
  }

  const getTransactionIcon = (type: string) => {
    if (type === "deposit") {
      return <ArrowDownLeft className="h-4 w-4 text-green-500" />
    }
    return <ArrowUpRight className="h-4 w-4 text-red-500" />
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "completed":
        return <Badge className="bg-green-100 text-green-700">Completed</Badge>
      case "pending":
        return <Badge className="bg-yellow-100 text-yellow-700">Pending</Badge>
      case "failed":
        return <Badge className="bg-red-100 text-red-700">Failed</Badge>
      default:
        return <Badge variant="secondary">{status}</Badge>
    }
  }

  // Get pending members count
  const { count: pendingMembers } = await supabase
    .from("members")
    .select("*", { count: "exact", head: true })
    .eq("organization_id", organization.id)
    .eq("status", "pending")

  return (
    <div className="min-h-screen bg-gray-50">
      <CooperativeNav user={user} organization={organization} pendingCount={pendingMembers || 0} />

      <main className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">Member Deposits & Transactions</h1>
          <p className="text-gray-600">Monitor all member financial activities</p>
        </div>

        {/* Stats Cards */}
        <div className="grid gap-6 md:grid-cols-3 mb-8">
          <Card className="bg-gradient-to-br from-green-500 to-green-600 text-white">
            <CardHeader className="pb-2">
              <CardDescription className="text-green-100">Total Deposits</CardDescription>
              <CardTitle className="text-3xl flex items-center gap-2">
                <ArrowDownLeft className="h-8 w-8" />
                {formatCurrency(totalDeposits)}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-green-100">From all members</p>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-blue-500 to-blue-600 text-white">
            <CardHeader className="pb-2">
              <CardDescription className="text-blue-100">Total Balance</CardDescription>
              <CardTitle className="text-3xl flex items-center gap-2">
                <Wallet className="h-8 w-8" />
                {formatCurrency(totalBalance)}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-blue-100">In member wallets</p>
            </CardContent>
          </Card>

          <Card className="bg-gradient-to-br from-purple-500 to-purple-600 text-white">
            <CardHeader className="pb-2">
              <CardDescription className="text-purple-100">Total Payments</CardDescription>
              <CardTitle className="text-3xl flex items-center gap-2">
                <TrendingUp className="h-8 w-8" />
                {formatCurrency(totalWithdrawals)}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-purple-100">Loan repayments & services</p>
            </CardContent>
          </Card>
        </div>

        {/* Transactions Table */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>All Transactions</CardTitle>
                <CardDescription>Complete transaction history</CardDescription>
              </div>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input placeholder="Search transactions..." className="pl-10 w-64" />
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {transactions && transactions.length > 0 ? (
              <div className="space-y-4">
                {transactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between p-4 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors"
                  >
                    <div className="flex items-center gap-4">
                      <div className="p-2 bg-white rounded-full shadow-sm">
                        {getTransactionIcon(tx.transaction_type)}
                      </div>
                      <div>
                        <p className="font-medium">{tx.members?.full_name || "Unknown Member"}</p>
                        <p className="text-sm text-gray-500 capitalize">
                          {tx.transaction_type.replace("_", " ")} • {tx.members?.member_id}
                        </p>
                        <p className="text-xs text-gray-400">
                          {new Date(tx.created_at).toLocaleDateString("en-NG", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p
                        className={`font-semibold ${
                          tx.transaction_type === "deposit" ? "text-green-600" : "text-red-600"
                        }`}
                      >
                        {tx.transaction_type === "deposit" ? "+" : "-"}
                        {formatCurrency(tx.amount)}
                      </p>
                      {getStatusBadge(tx.status)}
                      {tx.paystack_reference && (
                        <p className="text-xs text-gray-400 mt-1">Ref: {tx.paystack_reference}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-12">
                <Wallet className="h-12 w-12 text-gray-300 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900">No transactions yet</h3>
                <p className="text-gray-500">Member transactions will appear here</p>
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  )
}
