"use client";
import { useActionPassword } from "./use-action-password";
import { useMemberRequestKey } from "@/lib/member-request-key";

import { useEffect, useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";
import {
  PiggyBank,
  Plus,
  Calendar,
  TrendingUp,
  ArrowUpCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
} from "lucide-react";

type SavingsPlan = {
  id: string;
  plan_name: string;
  target_amount: number;
  current_amount: number;
  withdrawal_date: string;
  status: string;
  created_at: string;
  auto_debit_enabled: boolean;
  auto_debit_amount: number | null;
  auto_debit_frequency: string | null;
};

type WithdrawalRequest = {
  id: string;
  savings_plan_id: string;
  amount: number;
  reason: string;
  status: string;
  created_at: string;
  admin_response: string | null;
  savings_plans: {
    plan_name: string;
  };
};

export function CustomSavingsManager() {
  const requestKey = useMemberRequestKey();
  const { requestPassword, passwordDialog } = useActionPassword();
  const [savingsPlans, setSavingsPlans] = useState<SavingsPlan[]>([]);
  const [withdrawalRequests, setWithdrawalRequests] = useState<
    WithdrawalRequest[]
  >([]);
  const [walletBalance, setWalletBalance] = useState(0);
  const [loading, setLoading] = useState(true);

  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [isDepositDialogOpen, setIsDepositDialogOpen] = useState(false);
  const [isWithdrawDialogOpen, setIsWithdrawDialogOpen] = useState(false);
  const [isRequestDialogOpen, setIsRequestDialogOpen] = useState(false);

  const [selectedPlan, setSelectedPlan] = useState<SavingsPlan | null>(null);
  const [newPlan, setNewPlan] = useState({
    plan_name: "",
    target_amount: "",
    withdrawal_date: "",
    auto_debit_enabled: false,
    auto_debit_amount: "",
    auto_debit_frequency: "monthly",
  });
  const [depositAmount, setDepositAmount] = useState("");
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [withdrawalReason, setWithdrawalReason] = useState("");

  const { toast } = useToast();

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [plansRes, requestsRes, walletRes] = await Promise.all([
        fetch("/api/member/savings-plans", { credentials: "include" }),
        fetch("/api/member/withdrawal-requests", { credentials: "include" }),
        fetch("/api/member/wallet", { credentials: "include" }),
      ]);

      if (plansRes.ok) {
        const data = await plansRes.json();
        setSavingsPlans(data.plans || []);
      }

      if (requestsRes.ok) {
        const data = await requestsRes.json();
        setWithdrawalRequests(data.requests || []);
      }

      if (walletRes.ok) {
        const data = await walletRes.json();
        setWalletBalance(data.wallet?.balance || 0);
      }
    } catch (error) {
      console.error("[v0] Savings fetch error:", error);
      toast({
        title: "Error",
        description: "Failed to load savings data",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const createPlan = async () => {
    if (
      !newPlan.plan_name ||
      !newPlan.target_amount ||
      !newPlan.withdrawal_date
    ) {
      toast({
        title: "Validation Error",
        description: "Please fill all required fields",
        variant: "destructive",
      });
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/member/savings-plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(newPlan),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to create savings plan");
      }

      toast({
        title: "Success",
        description: "Savings plan created successfully!",
      });

      setIsCreateDialogOpen(false);
      setNewPlan({
        plan_name: "",
        target_amount: "",
        withdrawal_date: "",
        auto_debit_enabled: false,
        auto_debit_amount: "",
        auto_debit_frequency: "monthly",
      });
      fetchData();
    } catch (error) {
      console.error("[v0] Create plan error:", error);
      toast({
        title: "Error",
        description:
          error instanceof Error ? error.message : "Failed to create plan",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const depositToSavings = async () => {
    if (!selectedPlan || !depositAmount) return;

    const amount = Number(depositAmount);
    if (amount <= 0 || amount > walletBalance) {
      toast({
        title: "Invalid Amount",
        description: "Please enter a valid amount within your wallet balance",
        variant: "destructive",
      });
      return;
    }

    setLoading(true);
    try {
      const password = await requestPassword(
        "Move funds from your wallet into savings.",
      );
      if (!password) return;
      const response = await fetch(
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

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to deposit");
      }

      toast({
        title: "Success",
        description: `Deposited ${formatCurrency(amount)} to ${selectedPlan.plan_name}`,
      });

      requestKey.clear();
      setIsDepositDialogOpen(false);
      setDepositAmount("");
      fetchData();
    } catch (error) {
      console.error("[v0] Deposit error:", error);
      toast({
        title: "Error",
        description:
          error instanceof Error ? error.message : "Failed to deposit",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const withdrawFromSavings = async () => {
    if (!selectedPlan || !withdrawAmount) return;

    const amount = Number(withdrawAmount);
    if (amount <= 0 || amount > selectedPlan.current_amount) {
      toast({
        title: "Invalid Amount",
        description: "Please enter a valid amount within your savings balance",
        variant: "destructive",
      });
      return;
    }

    // Check if withdrawal date has passed
    const withdrawalDate = new Date(selectedPlan.withdrawal_date);
    const now = new Date();

    if (now < withdrawalDate) {
      toast({
        title: "Withdrawal Not Allowed",
        description: `You can only withdraw after ${formatDate(selectedPlan.withdrawal_date)}. Use 'Request Early Withdrawal' instead.`,
        variant: "destructive",
      });
      return;
    }

    setLoading(true);
    try {
      const password = await requestPassword(
        "Withdraw savings to your wallet.",
      );
      if (!password) return;
      const response = await fetch(
        `/api/member/savings/${selectedPlan.id}/withdraw`,
        {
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
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to withdraw");
      }

      toast({
        title: "Success",
        description: `Withdrawn ${formatCurrency(amount)} from ${selectedPlan.plan_name}`,
      });

      requestKey.clear();
      setIsWithdrawDialogOpen(false);
      setWithdrawAmount("");
      fetchData();
    } catch (error) {
      console.error("[v0] Withdrawal error:", error);
      toast({
        title: "Error",
        description:
          error instanceof Error ? error.message : "Failed to withdraw",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const requestEarlyWithdrawal = async () => {
    if (!selectedPlan || !withdrawAmount || !withdrawalReason) {
      toast({
        title: "Validation Error",
        description: "Please provide amount and reason for withdrawal",
        variant: "destructive",
      });
      return;
    }

    const amount = Number(withdrawAmount);
    if (amount <= 0 || amount > selectedPlan.current_amount) {
      toast({
        title: "Invalid Amount",
        description: "Please enter a valid amount",
        variant: "destructive",
      });
      return;
    }

    setLoading(true);
    try {
      const password = await requestPassword(
        "Request release of your savings funds.",
      );
      if (!password) return;
      const response = await fetch("/api/member/withdrawal-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          password,
          savings_plan_id: selectedPlan.id,
          amount,
          reason: withdrawalReason,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to submit request");
      }

      toast({
        title: "Request Submitted",
        description:
          "Your withdrawal request has been sent to the cooperative admin for approval",
      });

      setIsRequestDialogOpen(false);
      setWithdrawAmount("");
      setWithdrawalReason("");
      fetchData();
    } catch (error) {
      console.error("[v0] Request error:", error);
      toast({
        title: "Error",
        description:
          error instanceof Error ? error.message : "Failed to submit request",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
    }).format(amount);
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  };

  const calculateProgress = (current: number, target: number) => {
    return Math.min((current / target) * 100, 100);
  };

  const canWithdraw = (withdrawalDate: string) => {
    return new Date() >= new Date(withdrawalDate);
  };

  return (
    <div className="space-y-6">
      {passwordDialog}
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">My Savings</h2>
          <p className="text-muted-foreground">
            Manage your custom savings plans
          </p>
        </div>
        <Button onClick={() => setIsCreateDialogOpen(true)}>
          <Plus className="w-4 h-4 mr-2" />
          Create Savings Plan
        </Button>
      </div>

      {/* Wallet Balance */}
      <Card className="bg-gradient-to-r from-green-500 to-emerald-600 text-white">
        <CardHeader>
          <CardTitle className="text-white">Available Balance</CardTitle>
          <CardDescription className="text-green-50">
            Your wallet balance for deposits
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-3xl font-bold">{formatCurrency(walletBalance)}</p>
        </CardContent>
      </Card>

      {/* Savings Plans */}
      <div className="grid gap-4 md:grid-cols-2">
        {savingsPlans.length === 0 ? (
          <Card className="col-span-2">
            <CardContent className="flex flex-col items-center justify-center py-12">
              <PiggyBank className="w-16 h-16 text-muted-foreground mb-4" />
              <p className="text-lg font-medium">No savings plans yet</p>
              <p className="text-sm text-muted-foreground mb-4">
                Create your first custom savings plan
              </p>
              <Button onClick={() => setIsCreateDialogOpen(true)}>
                <Plus className="w-4 h-4 mr-2" />
                Create Plan
              </Button>
            </CardContent>
          </Card>
        ) : (
          savingsPlans.map((plan) => {
            const progress = calculateProgress(
              plan.current_amount,
              plan.target_amount,
            );
            const isWithdrawable = canWithdraw(plan.withdrawal_date);

            return (
              <Card
                key={plan.id}
                className={isWithdrawable ? "border-green-500" : ""}
              >
                <CardHeader>
                  <div className="flex items-start justify-between">
                    <div>
                      <CardTitle className="flex items-center gap-2">
                        <PiggyBank className="w-5 h-5" />
                        {plan.plan_name}
                      </CardTitle>
                      <CardDescription>
                        Created {formatDate(plan.created_at)}
                      </CardDescription>
                    </div>
                    <Badge variant={isWithdrawable ? "default" : "secondary"}>
                      {isWithdrawable ? "Ready" : "Locked"}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <div className="flex justify-between text-sm mb-2">
                      <span>Progress</span>
                      <span className="font-medium">
                        {progress.toFixed(1)}%
                      </span>
                    </div>
                    <Progress value={progress} className="h-2" />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-sm text-muted-foreground">
                        Current Amount
                      </p>
                      <p className="text-lg font-bold text-green-600">
                        {formatCurrency(plan.current_amount)}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">
                        Target Amount
                      </p>
                      <p className="text-lg font-bold">
                        {formatCurrency(plan.target_amount)}
                      </p>
                    </div>
                  </div>

                  <div className="p-3 bg-muted rounded-lg">
                    <div className="flex items-center gap-2 text-sm">
                      <Calendar className="w-4 h-4" />
                      <span className="text-muted-foreground">
                        Withdrawal Date:
                      </span>
                      <span className="font-medium">
                        {formatDate(plan.withdrawal_date)}
                      </span>
                    </div>
                  </div>

                  {plan.auto_debit_enabled && (
                    <Alert>
                      <TrendingUp className="h-4 w-4" />
                      <AlertTitle>Auto-Deposit Active</AlertTitle>
                      <AlertDescription>
                        {formatCurrency(plan.auto_debit_amount || 0)}{" "}
                        {plan.auto_debit_frequency}
                      </AlertDescription>
                    </Alert>
                  )}

                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setSelectedPlan(plan);
                        setIsDepositDialogOpen(true);
                      }}
                      className="flex-1"
                    >
                      <ArrowUpCircle className="w-4 h-4 mr-1" />
                      Deposit
                    </Button>

                    {isWithdrawable ? (
                      <Button
                        size="sm"
                        onClick={() => {
                          setSelectedPlan(plan);
                          setIsWithdrawDialogOpen(true);
                        }}
                        className="flex-1 bg-green-600 hover:bg-green-700"
                      >
                        <CheckCircle2 className="w-4 h-4 mr-1" />
                        Withdraw
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setSelectedPlan(plan);
                          setIsRequestDialogOpen(true);
                        }}
                        className="flex-1"
                      >
                        <AlertTriangle className="w-4 h-4 mr-1" />
                        Request
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
      </div>

      {/* Withdrawal Requests */}
      {withdrawalRequests.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Withdrawal Requests</CardTitle>
            <CardDescription>
              Track your early withdrawal requests
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {withdrawalRequests.map((request) => (
                <div
                  key={request.id}
                  className="flex items-center justify-between p-3 bg-muted rounded-lg"
                >
                  <div>
                    <p className="font-medium">
                      {request.savings_plans?.plan_name}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {formatCurrency(request.amount)} •{" "}
                      {formatDate(request.created_at)}
                    </p>
                    {request.status === "rejected" &&
                      request.admin_response && (
                        <p className="text-xs text-red-600 mt-1">
                          Reason: {request.admin_response}
                        </p>
                      )}
                  </div>
                  <Badge
                    variant={
                      request.status === "pending"
                        ? "secondary"
                        : request.status === "approved"
                          ? "default"
                          : "destructive"
                    }
                  >
                    {request.status}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Create Plan Dialog */}
      <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Create Savings Plan</DialogTitle>
            <DialogDescription>
              Set up a custom savings plan with your own target and withdrawal
              date
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Plan Name *</Label>
              <Input
                placeholder="e.g., Christmas Savings, Wedding Fund, Emergency Fund"
                value={newPlan.plan_name}
                onChange={(e) =>
                  setNewPlan({ ...newPlan, plan_name: e.target.value })
                }
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Target Amount *</Label>
                <Input
                  type="number"
                  placeholder="0.00"
                  value={newPlan.target_amount}
                  onChange={(e) =>
                    setNewPlan({ ...newPlan, target_amount: e.target.value })
                  }
                />
              </div>

              <div className="space-y-2">
                <Label>Withdrawal Date *</Label>
                <Input
                  type="date"
                  value={newPlan.withdrawal_date}
                  onChange={(e) =>
                    setNewPlan({ ...newPlan, withdrawal_date: e.target.value })
                  }
                  min={new Date().toISOString().split("T")[0]}
                />
              </div>
            </div>

            <Alert>
              <Clock className="h-4 w-4" />
              <AlertTitle>Withdrawal Lock</AlertTitle>
              <AlertDescription>
                You won't be able to withdraw until the selected date unless you
                request early withdrawal from admin
              </AlertDescription>
            </Alert>

            <div className="space-y-3 p-4 bg-muted rounded-lg">
              <div className="flex items-center justify-between">
                <Label>Auto-deposit (not available)</Label>
                <input
                  type="checkbox"
                  disabled
                  checked={newPlan.auto_debit_enabled}
                  onChange={(e) =>
                    setNewPlan({
                      ...newPlan,
                      auto_debit_enabled: e.target.checked,
                    })
                  }
                  className="w-4 h-4"
                />
              </div>

              {newPlan.auto_debit_enabled && (
                <>
                  <div className="space-y-2">
                    <Label>Auto-Deposit Amount</Label>
                    <Input
                      type="number"
                      placeholder="Amount to deposit automatically"
                      value={newPlan.auto_debit_amount}
                      onChange={(e) =>
                        setNewPlan({
                          ...newPlan,
                          auto_debit_amount: e.target.value,
                        })
                      }
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>Frequency</Label>
                    <Select
                      value={newPlan.auto_debit_frequency}
                      onValueChange={(value) =>
                        setNewPlan({ ...newPlan, auto_debit_frequency: value })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="daily">Daily</SelectItem>
                        <SelectItem value="weekly">Weekly</SelectItem>
                        <SelectItem value="monthly">Monthly</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setIsCreateDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button onClick={createPlan} disabled={loading}>
              Create Plan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Deposit Dialog */}
      <Dialog open={isDepositDialogOpen} onOpenChange={setIsDepositDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Deposit to Savings</DialogTitle>
            <DialogDescription>
              Transfer funds from your wallet to {selectedPlan?.plan_name}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="p-4 bg-muted rounded-lg">
              <p className="text-sm text-muted-foreground">
                Available in Wallet
              </p>
              <p className="text-2xl font-bold">
                {formatCurrency(walletBalance)}
              </p>
            </div>

            <div className="space-y-2">
              <Label>Amount to Deposit</Label>
              <Input
                type="number"
                placeholder="0.00"
                value={depositAmount}
                onChange={(e) => setDepositAmount(e.target.value)}
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                requestKey.clear();
                setIsDepositDialogOpen(false);
              }}
            >
              Cancel
            </Button>
            <Button onClick={depositToSavings} disabled={loading}>
              Deposit
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Withdraw Dialog */}
      <Dialog
        open={isWithdrawDialogOpen}
        onOpenChange={setIsWithdrawDialogOpen}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Withdraw from Savings</DialogTitle>
            <DialogDescription>
              Transfer funds from {selectedPlan?.plan_name} to your wallet
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="p-4 bg-muted rounded-lg">
              <p className="text-sm text-muted-foreground">
                Available in Savings
              </p>
              <p className="text-2xl font-bold">
                {formatCurrency(selectedPlan?.current_amount || 0)}
              </p>
            </div>

            <div className="space-y-2">
              <Label>Amount to Withdraw</Label>
              <Input
                type="number"
                placeholder="0.00"
                value={withdrawAmount}
                onChange={(e) => setWithdrawAmount(e.target.value)}
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                requestKey.clear();
                setIsWithdrawDialogOpen(false);
              }}
            >
              Cancel
            </Button>
            <Button onClick={withdrawFromSavings} disabled={loading}>
              Withdraw
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Early Withdrawal Request Dialog */}
      <Dialog open={isRequestDialogOpen} onOpenChange={setIsRequestDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Request Early Withdrawal</DialogTitle>
            <DialogDescription>
              Request approval from cooperative admin to withdraw before the
              scheduled date
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>Early Withdrawal</AlertTitle>
              <AlertDescription>
                This plan is locked until{" "}
                {selectedPlan && formatDate(selectedPlan.withdrawal_date)}. Your
                request will need admin approval.
              </AlertDescription>
            </Alert>

            <div className="space-y-2">
              <Label>Amount Needed</Label>
              <Input
                type="number"
                placeholder="0.00"
                value={withdrawAmount}
                onChange={(e) => setWithdrawAmount(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label>Reason for Early Withdrawal *</Label>
              <Textarea
                placeholder="Explain why you need to withdraw early..."
                value={withdrawalReason}
                onChange={(e) => setWithdrawalReason(e.target.value)}
                rows={4}
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setIsRequestDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button onClick={requestEarlyWithdrawal} disabled={loading}>
              Submit Request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
