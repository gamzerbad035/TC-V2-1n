"use client";
import { TestWallet } from "@/components/shared/test-wallet";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { MemberNav } from "@/components/member/member-nav";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Wallet,
  ArrowUpRight,
  ArrowDownLeft,
  History,
  Plus,
  RefreshCw,
  AlertCircle,
  CreditCard,
} from "lucide-react";
import { CooperativeBankTransfer } from "@/components/member/cooperative-bank-transfer";

import { toast } from "sonner";

export default function MemberWalletPage() {
  const router = useRouter();
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);
  const [member, setMember] = useState<any>(null);
  const [organization, setOrganization] = useState<any>(null);
  const [wallet, setWallet] = useState<any>(null);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [totalSavings, setTotalSavings] = useState(0);
  const [activeSavingsPlans, setActiveSavingsPlans] = useState(0);
  const [pendingBalance, setPendingBalance] = useState(0);

  const [startingPayment, setStartingPayment] = useState(false);
  const [depositAmount, setDepositAmount] = useState("");
  const [depositDialogOpen, setDepositDialogOpen] = useState(false);
  const [depositError, setDepositError] = useState("");
  const [testWallet, setTestWallet] = useState<any>(null);
  const [testWalletUnavailable, setTestWalletUnavailable] = useState(false);
  const [paymentsEnabled, setPaymentsEnabled] = useState(false);

  useEffect(() => {
    fetchWalletData();
  }, []);

  const fetchWalletData = async () => {
    setLoadError("");
    try {
      const res = await fetch("/api/member/wallet", { credentials: "include" });

      if (res.status === 401) {
        router.push("/member/login");
        return;
      }

      const data = await res.json();
      if (!res.ok) throw Error(data.error || "Wallet could not be loaded");
      if (!data.member || !data.organization || !data.wallet)
        throw Error("Wallet unavailable");
      setMember(data.member);
      setOrganization(data.organization);
      setWallet(data.wallet);
      setTransactions(data.transactions || []);
      setTotalSavings(data.totalSavings || 0);
      setActiveSavingsPlans(data.activeSavingsPlans || 0);
      setPendingBalance(data.pendingBalance || 0);

      setTestWallet(data.testWallet);
      setTestWalletUnavailable(!!data.testWalletUnavailable);
      setPaymentsEnabled(!!data.paymentsEnabled);
    } catch (error) {
      console.error("Error fetching wallet:", error);
      setLoadError(
        "Your wallet could not be loaded. Please retry before making a payment.",
      );
    } finally {
      setLoading(false);
    }
  };

  const handlePaystackSuccess = useCallback(async (reference: string) => {
    try {
      const verifyRes = await fetch("/api/member/wallet/verify-deposit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ reference }),
      });

      if (verifyRes.ok) {
        const verified = await verifyRes.json();
        toast.success(verified.message || "Deposit verified");
        fetchWalletData();
        setDepositDialogOpen(false);
        setDepositAmount("");
        setDepositError("");
      } else {
        const errorData = await verifyRes.json();
        setDepositError(errorData.error || "Payment verification failed");
      }
    } catch (error) {
      setDepositError("Payment verification failed. Please contact support.");
    }
  }, []);

  useEffect(() => {
    const reference = new URLSearchParams(window.location.search).get(
      "reference",
    );
    if (reference?.startsWith("TCM-")) handlePaystackSuccess(reference);
  }, [handlePaystackSuccess]);
  async function startPayment() {
    setStartingPayment(true);
    setDepositError("");
    try {
      const r = await fetch("/api/member/wallet/initialize-deposit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: Number(depositAmount) }),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      const url = new URL(d.authorization_url);
      if (url.protocol !== "https:" || url.hostname !== "checkout.paystack.com")
        throw Error("Unexpected payment destination");
      window.location.assign(url.href);
    } catch (e) {
      setDepositError(
        e instanceof Error ? e.message : "Payment could not start",
      );
    } finally {
      setStartingPayment(false);
    }
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
    }).format(amount || 0);
  };

  const getTransactionIcon = (type: string) => {
    switch (type) {
      case "deposit":
      case "loan_credit":
        return <ArrowDownLeft className="h-4 w-4 text-green-500" />;
      case "withdrawal":
      case "loan_disbursement":
      case "loan_repayment":
        return <ArrowUpRight className="h-4 w-4 text-red-500" />;
      default:
        return <CreditCard className="h-4 w-4 text-blue-500" />;
    }
  };

  const formatTransactionType = (type: string) => {
    const typeMap: Record<string, string> = {
      deposit: "Deposit",
      withdrawal: "Withdrawal",
      loan_credit: "Loan Received",
      loan_disbursement: "Loan Disbursement",
      loan_repayment: "Loan Repayment",
      transfer: "Transfer",
    };
    return typeMap[type] || type.replace(/_/g, " ");
  };

  const isCredit = (type: string) => {
    return ["deposit", "loan_credit"].includes(type);
  };

  const depositAmountValue = Number.parseFloat(depositAmount) || 0;
  const isValidDeposit = depositAmountValue >= 100;

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <div className="container mx-auto px-4 py-8">
          <Skeleton className="h-8 w-48 mb-8" />
          <div className="grid gap-6 md:grid-cols-3 mb-8">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-40" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!member || loadError)
    return (
      <main role="alert" className="mx-auto max-w-md p-8">
        <h1 className="text-xl font-semibold">Wallet could not be loaded</h1>
        <p className="mt-3">{loadError}</p>
        <Button className="mt-4" onClick={fetchWalletData}>
          Try again
        </Button>
      </main>
    );

  return (
    <div className="min-h-screen bg-background">
      <MemberNav member={member} organization={organization} />

      <main className="container mx-auto px-4 py-6 md:py-8">
        <div className="mb-6 md:mb-8">
          <h1 className="text-2xl font-bold text-foreground md:text-3xl">
            My Wallet
          </h1>
          <p className="text-sm text-muted-foreground">
            Manage your account balance and transactions
          </p>
        </div>

        <TestWallet data={testWallet} unavailable={testWalletUnavailable} />
        {paymentsEnabled && (
          <Alert className="mb-6 bg-blue-50 border-blue-200">
            <AlertCircle className="h-4 w-4 text-blue-600" />
            <AlertDescription className="text-sm text-blue-800">
              <strong>How to fund your wallet:</strong> Click the "Fund Wallet"
              button below to deposit money via Paystack. You can pay with your
              debit card, bank transfer, or USSD. Your wallet is credited after
              verification, less Paystack’s reported processing fee. Test
              payments never change real balances.
            </AlertDescription>
          </Alert>
        )}

        {/* Balance Cards */}
        <div className="grid grid-cols-1 gap-4 mb-6 md:grid-cols-4 md:gap-6 md:mb-8">
          <Card className="bg-gradient-to-br from-[#000080] to-[#1a0c5b] text-white">
            <CardHeader className="pb-2">
              <CardDescription className="text-blue-200">
                Available Balance
              </CardDescription>
              <CardTitle className="text-3xl flex items-center gap-2">
                <Wallet className="h-8 w-8" />
                {formatCurrency(wallet?.balance || 0)}
              </CardTitle>
              {pendingBalance > 0 && (
                <p className="text-sm text-yellow-300 mt-1">
                  + {formatCurrency(pendingBalance)} pending
                </p>
              )}
            </CardHeader>
            <CardContent>
              <Dialog
                open={depositDialogOpen}
                onOpenChange={setDepositDialogOpen}
              >
                <DialogTrigger asChild>
                  <Button variant="secondary" size="sm" className="mt-2">
                    <Plus className="h-4 w-4 mr-1" />
                    Fund Wallet
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Fund Your Wallet</DialogTitle>
                    <DialogDescription>
                      Enter amount to deposit via Paystack
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 pt-4">
                    {!paymentsEnabled && (
                      <Alert variant="destructive">
                        <AlertCircle className="h-4 w-4" />
                        <AlertDescription>
                          Payment not configured. Please contact your
                          cooperative.
                        </AlertDescription>
                      </Alert>
                    )}
                    <div className="space-y-2">
                      <Label>Amount (NGN)</Label>
                      <Input
                        type="number"
                        placeholder="Enter amount"
                        value={depositAmount}
                        onChange={(e) => setDepositAmount(e.target.value)}
                        min={100}
                      />
                      <p className="text-xs text-muted-foreground">
                        Minimum deposit: ₦100
                      </p>
                    </div>
                    {depositError && (
                      <Alert variant="destructive">
                        <AlertCircle className="h-4 w-4" />
                        <AlertDescription>{depositError}</AlertDescription>
                      </Alert>
                    )}
                    {paymentsEnabled && member && isValidDeposit ? (
                      <Button
                        type="button"
                        disabled={startingPayment}
                        onClick={startPayment}
                        className="w-full bg-[#000080] hover:bg-[#000060]"
                      >
                        {startingPayment
                          ? "Preparing payment…"
                          : `Pay ${formatCurrency(depositAmountValue)} with Paystack`}
                      </Button>
                    ) : (
                      <Button
                        disabled
                        className="w-full bg-[#000080] hover:bg-[#000060]"
                      >
                        {!paymentsEnabled
                          ? "Payment not configured"
                          : !isValidDeposit
                            ? "Enter amount (min ₦100)"
                            : "Loading..."}
                      </Button>
                    )}
                  </div>
                </DialogContent>
              </Dialog>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Total Deposits</CardDescription>
              <CardTitle className="text-2xl text-green-600">
                {formatCurrency(wallet?.total_deposits || 0)}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-muted-foreground">
                All-time deposits & loan credits
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Total Withdrawals</CardDescription>
              <CardTitle className="text-2xl text-red-600">
                {formatCurrency(wallet?.total_withdrawals || 0)}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-muted-foreground">
                All-time withdrawals & payments
              </p>
            </CardContent>
          </Card>

          <Card className="border-purple-200 bg-purple-50/50">
            <CardHeader className="pb-2">
              <CardDescription>Total Savings</CardDescription>
              <CardTitle className="text-2xl text-purple-600">
                {formatCurrency(totalSavings)}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-muted-foreground">
                Personal goals and cooperative programmes
              </p>
              <Button
                variant="link"
                size="sm"
                className="p-0 h-auto text-purple-600"
                onClick={() => router.push("/member/finance")}
              >
                Manage Savings
              </Button>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Transaction History</CardTitle>
                <CardDescription>
                  All your wallet activities including deposits, withdrawals,
                  and loan transactions
                </CardDescription>
              </div>
              <Button variant="outline" size="sm" onClick={fetchWalletData}>
                <RefreshCw className="h-4 w-4 mr-1" />
                Refresh
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {transactions.length > 0 ? (
              <div className="space-y-3">
                {transactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between p-3 bg-muted/50 rounded-lg hover:bg-muted/70 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`p-2 rounded-full ${isCredit(tx.transaction_type) ? "bg-green-100" : "bg-red-100"}`}
                      >
                        {getTransactionIcon(tx.transaction_type)}
                      </div>
                      <div>
                        <p className="font-medium text-sm">
                          {formatTransactionType(tx.transaction_type)}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {tx.description || "Transaction"}
                        </p>
                        <p className="text-xs text-muted-foreground">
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
                        className={`font-semibold ${isCredit(tx.transaction_type) ? "text-green-600" : "text-red-600"}`}
                      >
                        {isCredit(tx.transaction_type) ? "+" : "-"}
                        {formatCurrency(Math.abs(tx.amount))}
                      </p>
                      <Badge
                        variant={
                          tx.status === "completed" ? "default" : "secondary"
                        }
                        className="text-xs"
                      >
                        {tx.status}
                      </Badge>
                      {tx.balance_after !== undefined && (
                        <p className="text-xs text-muted-foreground mt-1">
                          Balance: {formatCurrency(tx.balance_after)}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-12">
                <History className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                <h3 className="text-lg font-medium">No transactions yet</h3>
                <p className="text-sm text-muted-foreground mb-4">
                  Fund your wallet or apply for a loan to see transactions here
                </p>
              </div>
            )}
          </CardContent>
        </Card>
        <div className="mt-6">
          <CooperativeBankTransfer
            memberCode={member?.member_id || "your member ID"}
          />
        </div>
      </main>
    </div>
  );
}
