"use client";
import { useActionPassword } from "./use-action-password";
import { AutomaticSavings } from "./automatic-savings";
import { goalFunds, withdrawalLabel } from "@/lib/savings-release";
import { savingsAmount, savingsReleaseTerms } from "@/lib/savings-goal";
import { SavingsGoalCreate } from "@/components/member/savings-goal-create";
import { useMemberRequestKey } from "@/lib/member-request-key";

import { useRef, useState, useEffect } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import {
  PiggyBank,
  Plus,
  Target,
  Calendar,
  Wallet,
  ArrowDownToLine,
  ArrowUpFromLine,
  Loader2,
  CheckCircle2,
  Lock,
  TrendingUp,
  History,
  Building2,
  AlertCircle,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import Link from "next/link";
import { toast } from "sonner";

interface SavingsPlan {
  id: string;
  name: string;
  description?: string;
  target_amount: number;
  current_amount: number;
  target_date?: string;
  auto_debit_enabled: boolean;
  auto_debit_amount?: number;
  auto_debit_frequency?: string;
  lock_until_target: boolean;
  status: string;
  created_at: string;
  completed_at?: string;
  savings_transactions?: SavingsTransaction[];
}

interface SavingsTransaction {
  id: string;
  transaction_type: string;
  amount: number;
  balance_before: number;
  balance_after: number;
  description?: string;
  source?: string;
  status: string;
  created_at: string;
}

interface MemberSavingsProps {
  walletBalance: number;
  walletAvailable?: boolean;
  onWalletUpdate: () => void;
}

export function MemberSavings({
  walletBalance,
  walletAvailable = true,
  onWalletUpdate,
}: MemberSavingsProps) {
  const requestKey = useMemberRequestKey();
  const { requestPassword, passwordDialog } = useActionPassword();
  const [savingsPlans, setSavingsPlans] = useState<SavingsPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [requestsReady, setRequestsReady] = useState(false);
  const [reason, setReason] = useState("");
  const busy = useRef(false);
  const [loadError, setLoadError] = useState("");
  const [requestsError, setRequestsError] = useState("");
  const [withdrawalRequests, setWithdrawalRequests] = useState<any[]>([]);

  // Dialog states
  const [depositDialogOpen, setDepositDialogOpen] = useState(false);
  const [withdrawDialogOpen, setWithdrawDialogOpen] = useState(false);
  const [detailsDialogOpen, setDetailsDialogOpen] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<SavingsPlan | null>(null);
  const [processing, setProcessing] = useState(false);

  // Form states
  const [depositAmount, setDepositAmount] = useState("");
  const [withdrawAmount, setWithdrawAmount] = useState("");

  useEffect(() => {
    fetchSavingsPlans();
    fetchWithdrawalRequests();
  }, []);

  const fetchSavingsPlans = async () => {
    setLoading(true);
    setLoadError("");
    try {
      const res = await fetch("/api/member/savings", {
        credentials: "include",
      });
      const data = await res.json();

      if (!res.ok) throw Error(data.error || "Savings could not be loaded.");
      if (res.ok) {
        setSavingsPlans(data.savingsPlans || []);
      }
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : "Savings could not be loaded.",
      );
    } finally {
      setLoading(false);
    }
  };

  const fetchWithdrawalRequests = async () => {
    setRequestsReady(false);
    setRequestsError("");
    try {
      const res = await fetch("/api/member/withdrawal-requests", {
        credentials: "include",
      });
      const data = await res.json();

      if (!res.ok || !Array.isArray(data.requests))
        throw Error("Release requests could not be loaded.");
      if (res.ok) {
        setWithdrawalRequests(data.requests);
        setRequestsReady(true);
      }
    } catch (error) {
      setWithdrawalRequests([]);
      setRequestsError(
        "Release requests could not be loaded. Retry before requesting another release.",
      );
    }
  };

  function funds(plan: SavingsPlan) {
    return goalFunds(plan, requestsReady ? withdrawalRequests : null);
  }
  const current = selectedPlan ? funds(selectedPlan) : null;
  const early = !!current?.locked;
  const limit = current ? (early ? current.unreserved : current.available) : 0;
  const handleDeposit = async () => {
    if (busy.current) return;
    if (!walletAvailable) {
      toast.error("Refresh your wallet before adding money.");
      return;
    }
    if (!selectedPlan || !depositAmount) {
      toast.error("Please enter an amount");
      return;
    }

    const amount = savingsAmount(depositAmount);
    if (amount == null) {
      toast.error("Enter a positive amount with up to two decimal places");
      return;
    }

    if (amount > walletBalance) {
      toast.error("Insufficient wallet balance");
      return;
    }

    busy.current = true;
    setProcessing(true);
    try {
      const password = await requestPassword(
        "Move " +
          formatCurrency(amount) +
          " from your wallet to " +
          selectedPlan.name +
          ".",
      );
      if (!password) return;
      const res = await fetch(
        `/api/member/savings/${selectedPlan.id}/deposit`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": requestKey.get({
              plan: selectedPlan.id,
              action: "deposit",
              amount,
            }),
          },
          credentials: "include",
          body: JSON.stringify({ amount, password }),
        },
      );

      const data = await res.json();

      if (!res.ok) {
        const errorMessage = data.error || "Failed to deposit";
        console.error("[v0] Deposit error:", {
          status: res.status,
          error: errorMessage,
          details: data.details,
          savingsPlanId: selectedPlan?.id,
        });
        toast.error(errorMessage);
        return;
      }

      toast.success(data.message || "Deposit successful!");
      if (data.targetReached) {
        toast.success("Congratulations! You've reached your savings target!", {
          duration: 5000,
        });
      }
      requestKey.clear();
      setDepositDialogOpen(false);
      setDepositAmount("");
      fetchSavingsPlans();
      onWalletUpdate();
    } catch (error) {
      toast.error("An error occurred");
    } finally {
      busy.current = false;
      setProcessing(false);
    }
  };

  const handleWithdraw = async () => {
    if (busy.current || !walletAvailable || !current) return;
    if (!selectedPlan || !withdrawAmount) {
      toast.error("Please enter an amount");
      return;
    }

    const amount = savingsAmount(withdrawAmount);
    if (amount == null) {
      toast.error("Enter a positive amount with up to two decimal places");
      return;
    }

    if (early && reason.trim().length < 3) {
      toast.error("Enter a reason for early release.");
      return;
    }
    if (amount > limit) {
      toast.error("This amount exceeds your unreserved savings.");
      return;
    }

    busy.current = true;
    setProcessing(true);
    try {
      const password = await requestPassword(
        early
          ? "Request early release of " +
              formatCurrency(amount) +
              " from " +
              selectedPlan.name +
              ". The amount will be reserved for review."
          : "Move " +
              formatCurrency(amount) +
              " from " +
              selectedPlan.name +
              " to your wallet now.",
      );
      if (!password) return;
      const res = early
        ? await fetch("/api/member/withdrawal-requests", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              password,
              amount,
              reason: reason.trim(),
              savings_plan_id: selectedPlan.id,
            }),
          })
        : await fetch(`/api/member/savings/${selectedPlan.id}/withdraw`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Idempotency-Key": requestKey.get({
                plan: selectedPlan.id,
                action: "withdraw",
                amount,
              }),
            },
            credentials: "include",
            body: JSON.stringify({ amount, password }),
          });

      const data = await res.json();

      if (!res.ok) {
        toast.error(
          data.error ||
            "Withdrawal could not be confirmed. Check your request history.",
        );
        if (early && res.status >= 500) {
          setWithdrawDialogOpen(false);
          await fetchWithdrawalRequests();
        }
        return;
      }

      toast.success(
        early
          ? "Request sent. Your savings are reserved until a decision or release."
          : data.message || "Savings released to wallet.",
      );
      requestKey.clear();
      setWithdrawDialogOpen(false);
      setWithdrawAmount("");
      fetchSavingsPlans();
      fetchWithdrawalRequests();
      onWalletUpdate();
    } catch (error) {
      toast.error(
        "Check your history before retrying. The outcome could not be confirmed.",
      );
      setWithdrawDialogOpen(false);
      await Promise.all([
        fetchSavingsPlans(),
        fetchWithdrawalRequests(),
        onWalletUpdate(),
      ]);
    } finally {
      busy.current = false;
      setProcessing(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
    }).format(amount || 0);
  };

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString("en-NG", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  const getProgressPercentage = (current: number, target: number) => {
    return Math.min((current / target) * 100, 100);
  };

  const openDepositDialog = (plan: SavingsPlan) => {
    if (!walletAvailable) {
      toast.error("Refresh your wallet before adding money.");
      return;
    }
    setSelectedPlan(plan);
    setDepositAmount("");
    setDepositDialogOpen(true);
  };

  const openWithdrawDialog = (plan: SavingsPlan) => {
    setSelectedPlan(plan);
    setWithdrawAmount("");
    setReason("");
    setWithdrawDialogOpen(true);
  };

  const openDetailsDialog = (plan: SavingsPlan) => {
    setSelectedPlan(plan);
    setDetailsDialogOpen(true);
  };

  if (loadError)
    return (
      <Alert variant="destructive">
        <AlertDescription>
          {loadError}{" "}
          <Button variant="outline" size="sm" onClick={fetchSavingsPlans}>
            Retry savings
          </Button>
        </AlertDescription>
      </Alert>
    );

  return (
    <div className="space-y-6">
      {passwordDialog}
      {loadError && (
        <Alert variant="destructive">
          <AlertDescription>
            {loadError}{" "}
            <Button variant="outline" size="sm" onClick={fetchSavingsPlans}>
              Retry savings
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {requestsError && (
        <Alert variant="destructive">
          <AlertDescription>
            {requestsError}{" "}
            <Button
              variant="outline"
              size="sm"
              onClick={fetchWithdrawalRequests}
            >
              Retry requests
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {!walletAvailable && (
        <Alert>
          <AlertDescription>
            Wallet balance is unavailable. Refresh it before adding money.
          </AlertDescription>
        </Alert>
      )}
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-xl font-semibold flex items-center gap-2">
            <PiggyBank className="h-5 w-5 text-[#0055E7]" />
            Personal goals
          </h2>
          <p className="text-sm text-muted-foreground">
            Choose a goal, add money from your wallet or set a schedule.
          </p>
        </div>
        <SavingsGoalCreate
          onCreated={() => {
            void fetchSavingsPlans();
          }}
        />
      </div>

      {/* Savings Plans List */}
      {loading ? (
        <div className="text-center py-8">
          <Loader2 className="h-8 w-8 animate-spin mx-auto text-muted-foreground" />
        </div>
      ) : savingsPlans.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="text-center py-12">
            <PiggyBank className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
            <h3 className="text-lg font-medium mb-2">No personal goals yet</h3>
            <p className="text-sm text-muted-foreground mb-4">
              Create a goal to choose a target amount and withdrawal conditions.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {savingsPlans.map((plan) => {
            const info = funds(plan);
            return (
              <Card
                key={plan.id}
                className={
                  plan.status === "completed"
                    ? "border-green-200 bg-green-50/50"
                    : ""
                }
              >
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between">
                    <div>
                      <CardTitle className="text-lg flex items-center gap-2">
                        {plan.name}
                        {plan.lock_until_target && plan.status === "active" && (
                          <Lock className="h-4 w-4 text-yellow-600" />
                        )}
                      </CardTitle>
                      {plan.description && (
                        <CardDescription className="mt-1">
                          {plan.description}
                        </CardDescription>
                      )}
                    </div>
                    <Badge
                      variant={
                        plan.status === "completed"
                          ? "default"
                          : plan.status === "active"
                            ? "secondary"
                            : "outline"
                      }
                    >
                      {plan.status === "completed" && (
                        <CheckCircle2 className="h-3 w-3 mr-1" />
                      )}
                      {plan.status}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="text-muted-foreground">Progress</span>
                      <span className="font-medium">
                        {formatCurrency(plan.current_amount)} /{" "}
                        {formatCurrency(plan.target_amount)}
                      </span>
                    </div>
                    <Progress
                      value={getProgressPercentage(
                        plan.current_amount,
                        plan.target_amount,
                      )}
                      className="h-2"
                    />
                    <p className="text-xs text-muted-foreground mt-1">
                      {getProgressPercentage(
                        plan.current_amount,
                        plan.target_amount,
                      ).toFixed(0)}
                      % of target
                    </p>
                  </div>

                  {plan.target_date && (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Calendar className="h-4 w-4" />
                      Earliest withdrawal: {formatDate(plan.target_date)}
                    </div>
                  )}

                  <AutomaticSavings
                    kind="goal"
                    target={plan.id}
                    name={plan.name}
                  />
                  <p className="text-xs text-muted-foreground">
                    {savingsReleaseTerms(
                      plan.lock_until_target &&
                        Number(plan.current_amount) <
                          Number(plan.target_amount),
                      plan.target_date || null,
                    )}{" "}
                  </p>
                  <div className="rounded-lg bg-blue-50 p-3 text-sm text-blue-950">
                    {info ? (
                      <>
                        <div className="flex flex-wrap justify-between gap-1">
                          Available to release{" "}
                          <strong>{formatCurrency(info.available)}</strong>
                        </div>
                        {info.reserved > 0 && (
                          <p className="mt-1 text-xs">
                            {formatCurrency(info.reserved)} reserved for pending
                            or approved requests.
                          </p>
                        )}
                        {info.locked && info.unreserved > 0 && (
                          <p className="mt-1 text-xs">
                            Early release requires cooperative approval.
                          </p>
                        )}
                      </>
                    ) : requestsError ? (
                      "Release amount unavailable"
                    ) : (
                      "Checking reservations…"
                    )}
                  </div>
                </CardContent>
                <CardFooter className="flex flex-wrap gap-2 pt-0 [&_button]:min-h-9 [&_button]:h-auto [&_button]:whitespace-normal">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => openDetailsDialog(plan)}
                    className="flex-1"
                  >
                    <History className="h-4 w-4 mr-1" />
                    History
                  </Button>
                  {plan.status === "active" && (
                    <Button
                      size="sm"
                      disabled={!walletAvailable}
                      onClick={() => openDepositDialog(plan)}
                      className="flex-1"
                    >
                      <ArrowDownToLine className="h-4 w-4 mr-1" />
                      Add money
                    </Button>
                  )}
                  {["active", "completed"].includes(plan.status) &&
                    Number(plan.current_amount) > 0 && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={
                          processing ||
                          !walletAvailable ||
                          !info ||
                          info.unreserved <= 0
                        }
                        onClick={() => openWithdrawDialog(plan)}
                        className="flex-1 whitespace-normal h-auto"
                      >
                        <ArrowUpFromLine className="h-4 w-4 mr-1" />
                        {info?.locked
                          ? "Request early release"
                          : "Release to wallet"}
                      </Button>
                    )}
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}

      {/* Withdrawal Requests History */}
      {withdrawalRequests.length > 0 && (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <History className="h-5 w-5" />
              Withdrawal requests
            </CardTitle>
            <CardDescription>
              History of your withdrawal requests and their status
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {withdrawalRequests.map((request) => {
                const statusStyles: Record<string, string> = {
                  pending: "bg-yellow-100 text-yellow-700",
                  approved: "bg-blue-100 text-blue-700",
                  rejected: "bg-red-100 text-red-700",
                  disbursed: "bg-green-100 text-green-700",
                  completed: "bg-green-100 text-green-700",
                };
                return (
                  <div
                    key={request.id}
                    className="flex flex-wrap items-center justify-between gap-2 p-3 bg-muted/50 rounded-lg"
                  >
                    <div className="min-w-0 flex-1 break-words">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium text-sm">
                          {request.savings_plans?.plan_name || "Savings Plan"}
                        </p>
                        <Badge
                          className={
                            "whitespace-normal " +
                            (statusStyles[request.status] || "bg-gray-100")
                          }
                        >
                          {withdrawalLabel(request)}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {new Date(request.created_at).toLocaleDateString(
                          "en-NG",
                          {
                            year: "numeric",
                            month: "short",
                            day: "numeric",
                          },
                        )}
                        {request.reason && ` - ${request.reason}`}
                      </p>
                      {request.rejection_reason && (
                        <p className="text-xs text-red-600 mt-1">
                          Reason: {request.rejection_reason}
                        </p>
                      )}
                    </div>
                    <p className="font-semibold">
                      {formatCurrency(request.amount)}
                    </p>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Deposit Dialog */}
      <Dialog
        open={depositDialogOpen}
        onOpenChange={(v) => {
          if (!processing) setDepositDialogOpen(v);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add to Savings</DialogTitle>
            <DialogDescription>
              Transfer from wallet to {selectedPlan?.name}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="p-3 bg-muted rounded-lg">
              <p className="text-sm text-muted-foreground">Wallet Balance</p>
              <p className="text-xl font-semibold">
                {formatCurrency(walletBalance)}
              </p>
            </div>
            <div className="space-y-2">
              <Label>Amount to Add (NGN)</Label>
              <Input
                type="number"
                min="0.01"
                step="0.01"
                disabled={processing}
                placeholder="Enter amount"
                value={depositAmount}
                onChange={(e) => setDepositAmount(e.target.value)}
              />
            </div>
            {selectedPlan && (
              <div className="text-sm text-muted-foreground">
                Current savings: {formatCurrency(selectedPlan.current_amount)} /{" "}
                {formatCurrency(selectedPlan.target_amount)}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={processing}
              onClick={() => {
                setDepositDialogOpen(false);
              }}
            >
              Cancel
            </Button>
            <Button
              onClick={handleDeposit}
              disabled={
                processing ||
                !walletAvailable ||
                !savingsAmount(depositAmount) ||
                Number(depositAmount) > walletBalance
              }
              className="bg-[#0055E7] hover:bg-[#0044B8]"
            >
              {processing ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : null}
              Add to Savings
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Withdraw Dialog */}
      <Dialog
        open={withdrawDialogOpen}
        onOpenChange={(v) => {
          if (!processing) setWithdrawDialogOpen(v);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {early ? "Request early release" : "Release to wallet"}
            </DialogTitle>
            <DialogDescription>
              {selectedPlan?.name} → Member wallet
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="p-3 bg-muted rounded-lg">
              <p className="text-sm text-muted-foreground">
                {early ? "Available to request" : "Available to release"}
              </p>
              <p className="text-xl font-semibold">{formatCurrency(limit)}</p>
            </div>

            <p className="text-sm text-slate-600">
              {early
                ? "Your cooperative will review the reason. The amount stays reserved until the request is declined or approved and released to your wallet."
                : "This transfer moves savings directly into your wallet."}
            </p>
            <div className="space-y-2">
              <Label>Amount to Withdraw (NGN)</Label>
              <Input
                type="number"
                min="0.01"
                step="0.01"
                disabled={processing}
                placeholder="Enter amount"
                value={withdrawAmount}
                onChange={(e) => setWithdrawAmount(e.target.value)}
              />
            </div>
            {early && (
              <label className="block text-sm">
                Reason for early release
                <textarea
                  disabled={processing}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  minLength={3}
                  maxLength={2000}
                  className="mt-2 block w-full rounded-lg border p-3"
                />
              </label>
            )}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={processing}
              onClick={() => {
                setWithdrawDialogOpen(false);
              }}
            >
              Cancel
            </Button>
            <Button
              onClick={handleWithdraw}
              disabled={
                processing ||
                !walletAvailable ||
                !savingsAmount(withdrawAmount) ||
                (early && reason.trim().length < 3) ||
                Number(withdrawAmount) > limit
              }
              className="bg-[#0055E7] hover:bg-[#0044B8]"
            >
              {processing ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : null}
              {early ? "Send request" : "Release to wallet"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Details/History Dialog */}
      <Dialog open={detailsDialogOpen} onOpenChange={setDetailsDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{selectedPlan?.name} - History</DialogTitle>
            <DialogDescription>
              Recent transactions for this savings plan. History includes up to
              100 savings entries across your goals.
            </DialogDescription>
          </DialogHeader>
          <ScrollArea className="max-h-[400px]">
            <div className="space-y-3 py-4">
              {selectedPlan?.savings_transactions &&
              selectedPlan.savings_transactions.length > 0 ? (
                selectedPlan.savings_transactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="flex flex-wrap items-center justify-between gap-2 p-3 bg-muted/50 rounded-lg"
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`p-2 rounded-full ${
                          tx.transaction_type === "deposit" ||
                          tx.transaction_type === "auto_debit"
                            ? "bg-green-100"
                            : "bg-red-100"
                        }`}
                      >
                        {tx.transaction_type === "deposit" ||
                        tx.transaction_type === "auto_debit" ? (
                          <ArrowDownToLine className="h-4 w-4 text-green-600" />
                        ) : (
                          <ArrowUpFromLine className="h-4 w-4 text-red-600" />
                        )}
                      </div>
                      <div>
                        <p className="text-sm font-medium capitalize">
                          {tx.transaction_type.replace("_", " ")}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {formatDate(tx.created_at)}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p
                        className={`font-semibold ${
                          tx.transaction_type === "deposit" ||
                          tx.transaction_type === "auto_debit"
                            ? "text-green-600"
                            : "text-red-600"
                        }`}
                      >
                        {tx.transaction_type === "deposit" ||
                        tx.transaction_type === "auto_debit"
                          ? "+"
                          : "-"}
                        {formatCurrency(tx.amount)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Wallet after: {formatCurrency(tx.balance_after)}
                      </p>
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center py-8 text-muted-foreground">
                  <History className="h-8 w-8 mx-auto mb-2 opacity-50" />
                  <p>No recent savings transactions</p>
                </div>
              )}
            </div>
          </ScrollArea>
        </DialogContent>
      </Dialog>
    </div>
  );
}
