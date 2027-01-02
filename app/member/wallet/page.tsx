"use client";

import { useRef, useEffect, useState, useCallback } from "react";
import { useCheckout } from "@/components/collections/checkout";
import { useRouter } from "next/navigation";
import { MemberNav, MemberPageLoading } from "@/components/member/member-nav";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
import { MemberAccounts } from "@/components/collections/member-accounts";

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
  const [testMode, setTestMode] = useState(false);
  const [paymentsEnabled, setPaymentsEnabled] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("fund") === "1") {
      setDepositDialogOpen(true);
    }
    fetchWalletData();
  }, []);

  const [page,setPage]=useState(1),[more,setMore]=useState(false),[query,setQuery]=useState(""),[reference,setReference]=useState(""),[updating,setUpdating]=useState(false)
  const generation=useRef(0)
  const fetchWalletData = async (target=1,ref="") => {
    const ticket=++generation.current
    setUpdating(true)
    setLoadError("");
    try {
      const res = await fetch("/api/member/wallet?"+new URLSearchParams({page:String(target),reference:ref}), {credentials:"include",cache:"no-store"});

      if(ticket!==generation.current)return
      if (res.status === 401) {
        router.push("/member/login");
        return;
      }

      const data = await res.json();
      if (!res.ok) throw Error(data.error || "Wallet could not be loaded");
      if (!data.member || !data.organization || !data.wallet)
        throw Error("Wallet unavailable");
      if(ticket!==generation.current)return
      setPage(target)
      setMore(!!data.hasMore)
      setReference(ref)
      setQuery(ref)
      setMember(data.member);
      setOrganization(data.organization);
      setWallet(data.wallet);
      setTransactions(data.transactions || []);
      setTotalSavings(data.totalSavings || 0);
      setActiveSavingsPlans(data.activeSavingsPlans || 0);
      setPendingBalance(data.pendingBalance || 0);

      setPaymentsEnabled(!!data.paymentsEnabled);
      setTestMode(!!data.testWallet);
    } catch (error) {
      if(ticket!==generation.current)return
      setLoadError(
        "Your wallet could not be loaded. Please retry before making a payment.",
      );
    } finally {
      if(ticket===generation.current){setLoading(false);setUpdating(false)}
    }
  };

  const checkout = useCheckout(
    "member",
    paymentsEnabled,
    () => void fetchWalletData(),
  );
  const [retryReference, setRetryReference] = useState("");
  const [verifying, setVerifying] = useState(false);
  const handlePaystackSuccess = useCallback(async (reference: string) => {
    setVerifying(true);
    setRetryReference(reference);
    try {
      const verifyRes = await fetch("/api/member/wallet/verify-deposit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ reference }),
      });

      if (verifyRes.ok) {
        const verified = await verifyRes.json();
        setRetryReference("");
        const url = new URL(location.href);
        url.searchParams.delete("reference");
        url.searchParams.delete("trxref");
        history.replaceState(history.state, "", url.href);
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
    } finally { setVerifying(false); }
  }, []);

  useEffect(() => {
    const reference = new URLSearchParams(window.location.search).get(
      "reference",
    );
    if (reference && /^TCM-[a-f0-9-]{36}$/i.test(reference)) handlePaystackSuccess(reference);
  }, [handlePaystackSuccess]);
  async function startPayment() {
    setStartingPayment(true);
    setDepositError("");
    try {
      if (await checkout.start(Number(depositAmount))) return;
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

  const isCredit = (tx: any) =>
    tx.metadata?.direction
      ? tx.metadata.direction === "credit"
      : ["deposit", "loan_credit", "loan_disbursement", "transfer"].includes(
          tx.transaction_type,
        );
  const depositAmountValue = Number.parseFloat(depositAmount) || 0;
  const isValidDeposit = depositAmountValue >= 100 && depositAmountValue <= 100000000 && /^\d+(\.\d{1,2})?$/.test(depositAmount);

  if (loading) return <MemberPageLoading label="Loading wallet" />;

  if (!member || loadError)
    return (
      <div className="min-h-screen bg-slate-50"><MemberNav member={null}/><main role="alert" className="mx-auto max-w-md p-8">
        <h1 className="text-xl font-semibold">Wallet could not be loaded</h1>
        <p className="mt-3">{loadError}</p>
        <Button className="mt-4" onClick={()=>fetchWalletData(page,reference)}>
          Try again
        </Button>
      </main></div>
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

        {testMode && (
          <Alert className="mb-5 border-amber-200 bg-amber-50">
            <AlertDescription>
              Test wallet · Do not use real funds. These transactions are
              simulated.
            </AlertDescription>
          </Alert>
        )}
        {retryReference && (
          <Alert className="mb-4 border-amber-200 bg-amber-50">
            <AlertDescription className="space-y-2">
              <p>{verifying ? "Checking your Paystack payment…" : "Payment unconfirmed. If you were debited, do not pay again. Check the status or send this reference to your cooperative."}</p>
              <p className="break-all font-mono">{retryReference}</p>
              <Button variant="outline" disabled={verifying} onClick={() => handlePaystackSuccess(retryReference)}>Check payment</Button>
            </AlertDescription>
          </Alert>
        )}
        {checkout.feedback}
        {checkout.available && (
          <p className="mb-5 text-sm text-slate-600">
            Choose Fund Wallet to make a deposit linked to your member ID. Your wallet updates after verification. Processing fees depend on the provider.
          </p>
        )}
        {/* Balance Cards */}
        <div className="fy-root grid grid-cols-1 gap-4 mb-6 sm:grid-cols-2 lg:grid-cols-4 md:mb-8 [&>[data-slot=card]]:rounded-[20px] [&_[data-slot=card-title]]:min-w-0 [&_[data-slot=card-title]]:text-[clamp(1rem,11cqi,1.7rem)] [&_[data-slot=card-title]]:tracking-tight [&_[data-slot=card-title]]:tabular-nums [&_[data-slot=card-title]]:[overflow-wrap:anywhere]">
          <Card className="fy-hero relative border-0 text-white">
            <CardHeader className="pb-2">
              <CardDescription className="flex items-center gap-2 text-blue-100">
                <Wallet size={16} />
                Available Balance
              </CardDescription>
              <CardTitle>{formatCurrency(wallet?.balance || 0)}</CardTitle>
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
                      Enter the amount and continue to your provider. If you choose bank transfer at checkout, use only the details for this payment before they expire.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 pt-4">
                    {checkout.picker}
                    {checkout.loading && !checkout.available && <p role="status">Checking payment methods…</p>}
                    {!checkout.loading && !checkout.available && (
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
                        step="0.01"
                      />
                      <p className="text-xs text-muted-foreground">
                        ₦100 minimum · Up to two decimal places
                      </p>
                    </div>
                    {depositError && (
                      <Alert variant="destructive">
                        <AlertCircle className="h-4 w-4" />
                        <AlertDescription>{depositError}</AlertDescription>
                      </Alert>
                    )}
                    {checkout.available && member && isValidDeposit ? (
                      <Button
                        type="button"
                        disabled={startingPayment}
                        onClick={startPayment}
                        className="w-full bg-[#0055E7] hover:bg-[#0044B8]"
                      >
                        {startingPayment
                          ? "Preparing payment…"
                          : `Pay ${formatCurrency(depositAmountValue)}`}
                      </Button>
                    ) : (
                      <Button
                        disabled
                        className="w-full bg-[#0055E7] hover:bg-[#0044B8]"
                      >
                        {!checkout.available
                          ? checkout.loading ? "Checking…" : "Payment not configured"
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
              <CardTitle className="text-emerald-700">
                {formatCurrency(wallet?.total_deposits || 0)}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-muted-foreground">
                Verified wallet deposits
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Total Withdrawals</CardDescription>
              <CardTitle className="text-red-700">
                {formatCurrency(wallet?.total_withdrawals || 0)}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-muted-foreground">
                Recorded withdrawals
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Total Savings</CardDescription>
              <CardTitle className="text-[#062363]">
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
                className="p-0 h-auto text-[#0055e7]"
                onClick={() => router.push("/member/savings")}
              >
                Manage Savings
              </Button>
            </CardContent>
          </Card>
        </div>

        {!testMode && member?.status === "active" && <MemberAccounts key={member.id} onSaved={()=>void fetchWalletData()} />}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Transaction History</CardTitle>
                <CardDescription>
                  {testMode?"Recent simulated entries":"Wallet entries, newest first"} · Page {page}
                  {transactions.length>0 && <span className="block text-xs">{[transactions.at(-1),transactions[0]].map(t=>new Date(t.created_at).toLocaleDateString("en-NG",{day:"numeric",month:"short",year:"numeric",timeZone:"Africa/Lagos"})).join(" – ")} · WAT</span>}
                </CardDescription>
              </div>
              <Button variant="outline" size="sm" onClick={()=>fetchWalletData(page,reference)}>
                <RefreshCw className="h-4 w-4 mr-1" />
                Refresh
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <form className="mb-4 flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();fetchWalletData(1,query.trim())}}>
              <input aria-label="Transaction reference" className="min-w-0 flex-1 rounded-lg border px-3 text-sm" placeholder="Exact transaction reference" maxLength={150} value={query} onChange={e=>setQuery(e.target.value)}/>
              <Button disabled={updating}>Search</Button>
              {reference && <Button type="button" variant="outline" onClick={()=>fetchWalletData()}>Clear</Button>}
            </form>
            {transactions.length > 0 ? (
              <div className="space-y-3">
                {transactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="flex flex-wrap items-center justify-between gap-3 p-3 [overflow-wrap:anywhere] bg-muted/50 rounded-lg hover:bg-muted/70 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`p-2 rounded-full ${isCredit(tx) ? "bg-green-100" : "bg-red-100"}`}
                      >
                        {isCredit(tx) ? (
                          <ArrowDownLeft size={16} />
                        ) : (
                          <ArrowUpRight size={16} />
                        )}
                      </div>
                      <div>
                        <p className="font-medium text-sm">
                          {formatTransactionType(tx.transaction_type)}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {tx.description || "Transaction"}
                          {tx.reference_number && (
                            <span className="mt-1 block break-all font-mono">
                              {tx.reference_number}
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(tx.created_at).toLocaleDateString("en-NG", {
                            timeZone: "Africa/Lagos",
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
                        className={`font-semibold ${isCredit(tx) ? "text-green-600" : "text-red-600"}`}
                      >
                        {isCredit(tx) ? "+" : "-"}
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
                      {tx.balance_after != null && (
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
                <h3 className="text-lg font-medium">{reference?"No matching reference":page>1?"No older entries":"No transactions yet"}</h3>
                <p className="text-sm text-muted-foreground mb-4">
                  {reference?"Check the full reference, including capital letters.":"Refresh to see recent activity."}
                </p>
              </div>
            )}
            <div className="mt-4 flex justify-between" aria-live="polite">
              <div>{page>1 && <Button variant="outline" disabled={updating} onClick={()=>fetchWalletData(page-1,reference)}>Newer</Button>}</div>
              {updating && "Updating…"}
              {more && <Button variant="outline" disabled={updating} onClick={()=>fetchWalletData(page+1,reference)}>Older</Button>}
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
