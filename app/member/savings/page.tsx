"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { MemberNav } from "@/components/member/member-nav"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog"
import { Wallet, TrendingUp, ArrowDownToLine, ArrowUpFromLine, Loader2, Eye, EyeOff } from "lucide-react"
import { toast } from "sonner"

export default function MemberSavingsPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [member, setMember] = useState<any>(null)
  const [organization, setOrganization] = useState<any>(null)
  const [wallet, setWallet] = useState<any>(null)
  const [transactions, setTransactions] = useState<any[]>([])
  const [depositDialogOpen, setDepositDialogOpen] = useState(false)
  const [withdrawDialogOpen, setWithdrawDialogOpen] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [depositAmount, setDepositAmount] = useState("")
  const [withdrawAmount, setWithdrawAmount] = useState("")
  const [showBalance, setShowBalance] = useState(true)

  useEffect(() => {
    fetchData()
  }, [])

  const fetchData = async () => {
    try {
      const [walletRes, transactionsRes] = await Promise.all([
        fetch("/api/member/wallet", { credentials: "include" }),
        fetch("/api/member/transactions", { credentials: "include" }),
      ])

      if (walletRes.status === 401) {
        router.push("/member/login")
        return
      }

      const walletData = await walletRes.json()
      const transactionsData = await transactionsRes.json()

      setMember(walletData.member)
      setOrganization(walletData.organization)
      setWallet(walletData.wallet)
      setTransactions(transactionsData.transactions || [])
    } catch (error) {
      console.error("Error fetching data:", error)
      toast.error("Failed to load savings data")
    } finally {
      setLoading(false)
    }
  }

  const handleDeposit = async () => {
    const amount = Number.parseFloat(depositAmount)
    if (!amount || amount <= 0) {
      toast.error("Please enter a valid amount")
      return
    }

    setProcessing(true)

    try {
      const res = await fetch("/api/member/deposit/initialize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ amount }),
      })

      const data = await res.json()

      if (!res.ok) {
        toast.error(data.error || "Failed to initialize deposit")
        setProcessing(false)
        return
      }

      // Redirect to Paystack
      if (data.authorization_url) {
        window.location.href = data.authorization_url
      }
    } catch (error) {
      toast.error("An error occurred. Please try again.")
      setProcessing(false)
    }
  }

  const handleWithdraw = async () => {
    const amount = Number.parseFloat(withdrawAmount)
    if (!amount || amount <= 0) {
      toast.error("Please enter a valid amount")
      return
    }

    if (amount > (wallet?.balance || 0)) {
      toast.error("Insufficient balance")
      return
    }

    setProcessing(true)

    try {
      const res = await fetch("/api/member/wallet/withdraw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ amount }),
      })

      const data = await res.json()

      if (!res.ok) {
        toast.error(data.error || "Failed to withdraw")
        setProcessing(false)
        return
      }

      toast.success("Withdrawal request submitted successfully")
      setWithdrawDialogOpen(false)
      setWithdrawAmount("")
      fetchData()
    } catch (error) {
      toast.error("An error occurred. Please try again.")
    } finally {
      setProcessing(false)
    }
  }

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

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <div className="container mx-auto px-4 py-8">
          <Skeleton className="h-8 w-48 mb-8" />
          <Skeleton className="h-64" />
        </div>
      </div>
    )
  }

  if (!member) return null

  const savingsTransactions = transactions.filter(
    (t) => t.transaction_type === "deposit" || t.transaction_type === "withdrawal",
  )

  return (
    <div className="min-h-screen bg-background">
      <MemberNav member={member} organization={organization} />

      <main className="container mx-auto px-4 py-6 md:py-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-foreground md:text-3xl">My Savings</h1>
            <p className="text-sm text-muted-foreground">Manage your personal savings account</p>
          </div>
        </div>

        {/* Balance Card */}
        <Card className="bg-gradient-to-br from-[#000080] to-[#000060] text-white mb-6">
          <CardContent className="p-6">
            <div className="flex items-start justify-between mb-4">
              <div>
                <p className="text-white/80 text-sm mb-1">Total Savings</p>
                <div className="flex items-center gap-2">
                  {showBalance ? (
                    <h2 className="text-3xl font-bold">{formatCurrency(wallet?.balance || 0)}</h2>
                  ) : (
                    <h2 className="text-3xl font-bold">₦ ••••••</h2>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowBalance(!showBalance)}
                    className="text-white hover:text-white/80 hover:bg-white/10"
                  >
                    {showBalance ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </Button>
                </div>
              </div>
              <Wallet className="h-12 w-12 text-white/50" />
            </div>
            <div className="grid grid-cols-2 gap-4 mt-6 pt-4 border-t border-white/20">
              <Dialog open={depositDialogOpen} onOpenChange={setDepositDialogOpen}>
                <DialogTrigger asChild>
                  <Button className="bg-white text-[#000080] hover:bg-white/90">
                    <ArrowDownToLine className="h-4 w-4 mr-2" />
                    Deposit
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Deposit to Savings</DialogTitle>
                    <DialogDescription>
                      Enter the amount you want to deposit. You'll be redirected to Paystack to complete the payment.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 pt-4">
                    <div className="space-y-2">
                      <Label>Amount (NGN)</Label>
                      <Input
                        type="number"
                        placeholder="Enter amount"
                        value={depositAmount}
                        onChange={(e) => setDepositAmount(e.target.value)}
                        min="100"
                      />
                    </div>
                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setDepositDialogOpen(false)} disabled={processing}>
                      Cancel
                    </Button>
                    <Button onClick={handleDeposit} disabled={processing}>
                      {processing ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Processing...
                        </>
                      ) : (
                        "Continue to Payment"
                      )}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>

              <Dialog open={withdrawDialogOpen} onOpenChange={setWithdrawDialogOpen}>
                <DialogTrigger asChild>
                  <Button variant="outline" className="bg-transparent border-white text-white hover:bg-white/10">
                    <ArrowUpFromLine className="h-4 w-4 mr-2" />
                    Withdraw
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Withdraw from Savings</DialogTitle>
                    <DialogDescription>
                      Enter the amount you want to withdraw. Funds will be sent to your registered bank account.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 pt-4">
                    <div className="bg-muted p-3 rounded-lg text-sm">
                      <p className="font-medium">Available Balance</p>
                      <p className="text-2xl font-bold text-[#000080]">{formatCurrency(wallet?.balance || 0)}</p>
                    </div>
                    <div className="space-y-2">
                      <Label>Amount (NGN)</Label>
                      <Input
                        type="number"
                        placeholder="Enter amount"
                        value={withdrawAmount}
                        onChange={(e) => setWithdrawAmount(e.target.value)}
                        min="100"
                        max={wallet?.balance || 0}
                      />
                    </div>
                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setWithdrawDialogOpen(false)} disabled={processing}>
                      Cancel
                    </Button>
                    <Button onClick={handleWithdraw} disabled={processing}>
                      {processing ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Processing...
                        </>
                      ) : (
                        "Submit Withdrawal"
                      )}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>
          </CardContent>
        </Card>

        {/* Stats */}
        <div className="grid grid-cols-2 gap-4 mb-6 md:grid-cols-3">
          <Card>
            <CardHeader className="pb-2 p-4">
              <CardDescription className="text-xs">Total Deposited</CardDescription>
              <CardTitle className="text-xl text-green-600">{formatCurrency(wallet?.total_deposits || 0)}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2 p-4">
              <CardDescription className="text-xs">Total Withdrawn</CardDescription>
              <CardTitle className="text-xl text-red-600">{formatCurrency(wallet?.total_withdrawals || 0)}</CardTitle>
            </CardHeader>
          </Card>
          <Card className="col-span-2 md:col-span-1">
            <CardHeader className="pb-2 p-4">
              <CardDescription className="text-xs">Transactions</CardDescription>
              <CardTitle className="text-xl">{savingsTransactions.length}</CardTitle>
            </CardHeader>
          </Card>
        </div>

        {/* Transaction History */}
        <Card>
          <CardHeader>
            <CardTitle>Transaction History</CardTitle>
            <CardDescription>Your recent savings transactions</CardDescription>
          </CardHeader>
          <CardContent>
            {savingsTransactions.length === 0 ? (
              <div className="py-12 text-center">
                <TrendingUp className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                <h3 className="text-lg font-medium">No transactions yet</h3>
                <p className="text-sm text-muted-foreground">Start saving by making your first deposit</p>
              </div>
            ) : (
              <div className="space-y-3">
                {savingsTransactions.map((transaction) => (
                  <div
                    key={transaction.id}
                    className="flex items-center justify-between p-3 border rounded-lg hover:bg-muted/50"
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center ${
                          transaction.transaction_type === "deposit"
                            ? "bg-green-100 text-green-600"
                            : "bg-red-100 text-red-600"
                        }`}
                      >
                        {transaction.transaction_type === "deposit" ? (
                          <ArrowDownToLine className="h-5 w-5" />
                        ) : (
                          <ArrowUpFromLine className="h-5 w-5" />
                        )}
                      </div>
                      <div>
                        <p className="font-medium capitalize">{transaction.transaction_type}</p>
                        <p className="text-sm text-muted-foreground">{formatDate(transaction.created_at)}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p
                        className={`font-semibold ${
                          transaction.transaction_type === "deposit" ? "text-green-600" : "text-red-600"
                        }`}
                      >
                        {transaction.transaction_type === "deposit" ? "+" : "-"}
                        {formatCurrency(Math.abs(transaction.amount))}
                      </p>
                      <Badge variant={transaction.status === "completed" ? "default" : "secondary"} className="text-xs">
                        {transaction.status}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  )
}
