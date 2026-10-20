"use client";
import { useMemberRequestKey } from "@/lib/member-request-key";

import { useState, useEffect } from "react";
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
import { Switch } from "@/components/ui/switch";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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

interface MemberBankDetails {
  bank_account_number?: string;
  bank_account_name?: string;
  bank_code?: string;
  bank_name?: string;
}

interface MemberSavingsProps {
  walletBalance: number;
  onWalletUpdate: () => void;
  memberBankDetails?: MemberBankDetails;
}

const NIGERIAN_BANKS: Record<string, string> = {
  "044": "Access Bank",
  "023": "Citibank Nigeria",
  "063": "Diamond Bank",
  "050": "Ecobank Nigeria",
  "084": "Enterprise Bank",
  "070": "Fidelity Bank",
  "011": "First Bank of Nigeria",
  "214": "First City Monument Bank",
  "058": "Guaranty Trust Bank",
  "030": "Heritage Bank",
  "301": "Jaiz Bank",
  "082": "Keystone Bank",
  "014": "MainStreet Bank",
  "076": "Polaris Bank",
  "039": "Stanbic IBTC Bank",
  "232": "Sterling Bank",
  "032": "Union Bank of Nigeria",
  "033": "United Bank for Africa",
  "215": "Unity Bank",
  "035": "Wema Bank",
  "057": "Zenith Bank",
  "100": "Opay",
  "101": "PalmPay",
  "102": "Kuda Bank",
  "103": "Moniepoint",
};

export function MemberSavings({
  walletBalance,
  onWalletUpdate,
  memberBankDetails,
}: MemberSavingsProps) {
  const requestKey = useMemberRequestKey();
  const [savingsPlans, setSavingsPlans] = useState<SavingsPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalSavings, setTotalSavings] = useState(0);
  const [withdrawalRequests, setWithdrawalRequests] = useState<any[]>([]);

  // Dialog states
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [depositDialogOpen, setDepositDialogOpen] = useState(false);
  const [withdrawDialogOpen, setWithdrawDialogOpen] = useState(false);
  const [detailsDialogOpen, setDetailsDialogOpen] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<SavingsPlan | null>(null);
  const [processing, setProcessing] = useState(false);

  // Form states
  const [newPlan, setNewPlan] = useState({
    name: "",
    description: "",
    targetAmount: "",
    targetDate: "",
    autoDebitEnabled: false,
    autoDebitAmount: "",
    autoDebitFrequency: "monthly",
    lockUntilTarget: false,
  });
  const [depositAmount, setDepositAmount] = useState("");
  const [withdrawAmount, setWithdrawAmount] = useState("");

  useEffect(() => {
    fetchSavingsPlans();
    fetchWithdrawalRequests();
  }, []);

  const fetchSavingsPlans = async () => {
    try {
      const res = await fetch("/api/member/savings", {
        credentials: "include",
      });
      const data = await res.json();

      if (res.ok) {
        setSavingsPlans(data.savingsPlans || []);
        setTotalSavings(data.totalSavings || 0);
      }
    } catch (error) {
      console.error("Error fetching savings plans:", error);
    } finally {
      setLoading(false);
    }
  };

  const fetchWithdrawalRequests = async () => {
    try {
      const res = await fetch("/api/member/withdrawal-requests", {
        credentials: "include",
      });
      const data = await res.json();

      if (res.ok) {
        setWithdrawalRequests(data.requests || []);
      }
    } catch (error) {
      console.error("Error fetching withdrawal requests:", error);
    }
  };

  const handleCreatePlan = async () => {
    if (!newPlan.name || !newPlan.targetAmount) {
      toast.error("Please enter a name and target amount");
      return;
    }

    setProcessing(true);
    try {
      const res = await fetch("/api/member/savings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(newPlan),
      });

      const data = await res.json();

      if (!res.ok) {
        toast.error(data.error || "Failed to create savings plan");
        return;
      }

      toast.success(data.message || "Savings plan created!");
      setCreateDialogOpen(false);
      setNewPlan({
        name: "",
        description: "",
        targetAmount: "",
        targetDate: "",
        autoDebitEnabled: false,
        autoDebitAmount: "",
        autoDebitFrequency: "monthly",
        lockUntilTarget: false,
      });
      fetchSavingsPlans();
    } catch (error) {
      toast.error("An error occurred");
    } finally {
      setProcessing(false);
    }
  };

  const handleDeposit = async () => {
    if (!selectedPlan || !depositAmount) {
      toast.error("Please enter an amount");
      return;
    }

    const amount = Number(depositAmount);
    if (amount <= 0) {
      toast.error("Please enter a valid amount");
      return;
    }

    if (amount > walletBalance) {
      toast.error("Insufficient wallet balance");
      return;
    }

    setProcessing(true);
    try {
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
          body: JSON.stringify({ amount }),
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
      setProcessing(false);
    }
  };

  const handleWithdraw = async () => {
    if (!selectedPlan || !withdrawAmount) {
      toast.error("Please enter an amount");
      return;
    }

    const amount = Number(withdrawAmount);
    if (amount <= 0) {
      toast.error("Please enter a valid amount");
      return;
    }

    if (amount > selectedPlan.current_amount) {
      toast.error("Insufficient savings balance");
      return;
    }

    setProcessing(true);
    try {
      const res = await fetch(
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
          body: JSON.stringify({ amount }),
        },
      );

      const data = await res.json();

      if (!res.ok) {
        toast.error(data.error || "Failed to withdraw");
        return;
      }

      toast.success(data.message || "Withdrawal successful!");
      requestKey.clear();
      setWithdrawDialogOpen(false);
      setWithdrawAmount("");
      fetchSavingsPlans();
      fetchWithdrawalRequests();
      onWalletUpdate();
    } catch (error) {
      toast.error("An error occurred");
    } finally {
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

  const SAVINGS_TEMPLATES = [
    { name: "Wedding Savings", icon: "💒" },
    { name: "Christmas Savings", icon: "🎄" },
    { name: "Emergency Fund", icon: "🏥" },
    { name: "Education Fund", icon: "📚" },
    { name: "House Rent", icon: "🏠" },
    { name: "Vacation Fund", icon: "✈️" },
    { name: "Car Purchase", icon: "🚗" },
    { name: "Business Investment", icon: "💼" },
  ];

  const openDepositDialog = (plan: SavingsPlan) => {
    setSelectedPlan(plan);
    setDepositDialogOpen(true);
  };

  const openWithdrawDialog = (plan: SavingsPlan) => {
    setSelectedPlan(plan);
    setWithdrawDialogOpen(true);
  };

  const openDetailsDialog = (plan: SavingsPlan) => {
    setSelectedPlan(plan);
    setDetailsDialogOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-xl font-semibold flex items-center gap-2">
            <PiggyBank className="h-5 w-5 text-[#000080]" />
            My Savings
          </h2>
          <p className="text-sm text-muted-foreground">
            Create and manage your savings goals
          </p>
        </div>
        <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
          <DialogTrigger asChild>
            <Button className="bg-[#000080] hover:bg-[#000060]">
              <Plus className="h-4 w-4 mr-2" />
              New Savings Plan
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Create Savings Plan</DialogTitle>
              <DialogDescription>Set up a new savings goal</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              {/* Quick Templates */}
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">
                  Quick Templates
                </Label>
                <div className="flex flex-wrap gap-2">
                  {SAVINGS_TEMPLATES.slice(0, 4).map((template) => (
                    <Button
                      key={template.name}
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setNewPlan({ ...newPlan, name: template.name })
                      }
                      className={
                        newPlan.name === template.name
                          ? "border-[#000080] bg-blue-50"
                          : ""
                      }
                    >
                      {template.icon} {template.name}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <Label>Plan Name *</Label>
                <Input
                  placeholder="e.g., Wedding Savings"
                  value={newPlan.name}
                  onChange={(e) =>
                    setNewPlan({ ...newPlan, name: e.target.value })
                  }
                />
              </div>

              <div className="space-y-2">
                <Label>Description (Optional)</Label>
                <Textarea
                  placeholder="What are you saving for?"
                  value={newPlan.description}
                  onChange={(e) =>
                    setNewPlan({ ...newPlan, description: e.target.value })
                  }
                  rows={2}
                />
              </div>

              <div className="space-y-2">
                <Label>Target Amount (NGN) *</Label>
                <Input
                  type="number"
                  placeholder="Enter target amount"
                  value={newPlan.targetAmount}
                  onChange={(e) =>
                    setNewPlan({ ...newPlan, targetAmount: e.target.value })
                  }
                />
              </div>

              <div className="space-y-2">
                <Label>Target Date (Optional)</Label>
                <Input
                  type="date"
                  value={newPlan.targetDate}
                  onChange={(e) =>
                    setNewPlan({ ...newPlan, targetDate: e.target.value })
                  }
                  min={new Date().toISOString().split("T")[0]}
                />
              </div>

              <Separator />

              <div className="space-y-4">
                <h4 className="text-sm font-medium">Optional Features</h4>

                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label className="text-sm">Lock Until Target</Label>
                    <p className="text-xs text-muted-foreground">
                      Cannot withdraw until target is reached
                    </p>
                  </div>
                  <Switch
                    checked={newPlan.lockUntilTarget}
                    onCheckedChange={(checked) =>
                      setNewPlan({ ...newPlan, lockUntilTarget: checked })
                    }
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label className="text-sm">Auto-Debit</Label>
                    <p className="text-xs text-muted-foreground">
                      Scheduled deductions are not active. Contribute manually.
                    </p>
                  </div>
                  <Switch
                    disabled
                    checked={newPlan.autoDebitEnabled}
                    onCheckedChange={(checked) =>
                      setNewPlan({ ...newPlan, autoDebitEnabled: checked })
                    }
                  />
                </div>

                {newPlan.autoDebitEnabled && (
                  <div className="grid grid-cols-2 gap-3 pt-2">
                    <div className="space-y-2">
                      <Label className="text-xs">Amount</Label>
                      <Input
                        type="number"
                        placeholder="Amount"
                        value={newPlan.autoDebitAmount}
                        onChange={(e) =>
                          setNewPlan({
                            ...newPlan,
                            autoDebitAmount: e.target.value,
                          })
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-xs">Frequency</Label>
                      <Select
                        value={newPlan.autoDebitFrequency}
                        onValueChange={(value) =>
                          setNewPlan({ ...newPlan, autoDebitFrequency: value })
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
                  </div>
                )}
              </div>
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setCreateDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                onClick={handleCreatePlan}
                disabled={processing}
                className="bg-[#000080] hover:bg-[#000060]"
              >
                {processing ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : null}
                Create Plan
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {/* Total Savings Card */}
      <Card className="bg-gradient-to-br from-[#000080] to-[#1a0c5b] text-white">
        <CardHeader className="pb-2">
          <CardDescription className="text-blue-200">
            Total Savings
          </CardDescription>
          <CardTitle className="text-3xl flex items-center gap-2">
            <TrendingUp className="h-8 w-8" />
            {formatCurrency(totalSavings)}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-blue-200">
            Across {savingsPlans.filter((p) => p.status === "active").length}{" "}
            active savings plan(s)
          </p>
        </CardContent>
      </Card>

      {/* Savings Plans List */}
      {loading ? (
        <div className="text-center py-8">
          <Loader2 className="h-8 w-8 animate-spin mx-auto text-muted-foreground" />
        </div>
      ) : savingsPlans.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="text-center py-12">
            <PiggyBank className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
            <h3 className="text-lg font-medium mb-2">No Savings Plans Yet</h3>
            <p className="text-sm text-muted-foreground mb-4">
              Start saving for your goals by creating your first savings plan
            </p>
            <Button
              onClick={() => setCreateDialogOpen(true)}
              className="bg-[#000080] hover:bg-[#000060]"
            >
              <Plus className="h-4 w-4 mr-2" />
              Create First Savings Plan
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {savingsPlans.map((plan) => (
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
                    Target: {formatDate(plan.target_date)}
                  </div>
                )}

                {plan.auto_debit_enabled && (
                  <div className="text-xs bg-blue-50 text-blue-700 px-2 py-1 rounded">
                    Auto-debit: {formatCurrency(plan.auto_debit_amount || 0)}{" "}
                    {plan.auto_debit_frequency}
                  </div>
                )}
              </CardContent>
              <CardFooter className="flex gap-2 pt-0">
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
                  <>
                    <Button
                      size="sm"
                      onClick={() => openDepositDialog(plan)}
                      className="flex-1 bg-[#000080] hover:bg-[#000060]"
                    >
                      <ArrowDownToLine className="h-4 w-4 mr-1" />
                      Add
                    </Button>
                    {!plan.lock_until_target && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openWithdrawDialog(plan)}
                        className="flex-1"
                      >
                        <ArrowUpFromLine className="h-4 w-4 mr-1" />
                        Withdraw
                      </Button>
                    )}
                  </>
                )}
              </CardFooter>
            </Card>
          ))}
        </div>
      )}

      {/* Withdrawal Requests History */}
      {withdrawalRequests.length > 0 && (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <History className="h-5 w-5" />
              Withdrawal Requests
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
                    className="flex items-center justify-between p-3 bg-muted/50 rounded-lg"
                  >
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-sm">
                          {request.savings_plans?.plan_name || "Savings Plan"}
                        </p>
                        <Badge
                          className={
                            statusStyles[request.status] || "bg-gray-100"
                          }
                        >
                          {request.status}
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
                    <p className="font-semibold text-red-600">
                      -{formatCurrency(request.amount)}
                    </p>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Deposit Dialog */}
      <Dialog open={depositDialogOpen} onOpenChange={setDepositDialogOpen}>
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
              onClick={() => {
                requestKey.clear();
                setDepositDialogOpen(false);
              }}
            >
              Cancel
            </Button>
            <Button
              onClick={handleDeposit}
              disabled={
                processing ||
                !depositAmount ||
                Number(depositAmount) > walletBalance
              }
              className="bg-[#000080] hover:bg-[#000060]"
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
      <Dialog open={withdrawDialogOpen} onOpenChange={setWithdrawDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Withdraw from Savings</DialogTitle>
            <DialogDescription>
              Release available savings from {selectedPlan?.name}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="p-3 bg-muted rounded-lg">
              <p className="text-sm text-muted-foreground">Savings Balance</p>
              <p className="text-xl font-semibold">
                {formatCurrency(selectedPlan?.current_amount || 0)}
              </p>
            </div>

            <Alert>
              <AlertTitle>Destination: your member wallet</AlertTitle>
              <AlertDescription>
                Available savings are released to your wallet. Date locks,
                target locks and pending withdrawal reservations still apply.
                This action does not send a bank payment.
              </AlertDescription>
            </Alert>
            <div className="space-y-2">
              <Label>Amount to Withdraw (NGN)</Label>
              <Input
                type="number"
                placeholder="Enter amount"
                value={withdrawAmount}
                onChange={(e) => setWithdrawAmount(e.target.value)}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Savings locked by a date or target cannot be released here.
              Contact your cooperative to discuss an early-release request.
            </p>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                requestKey.clear();
                setWithdrawDialogOpen(false);
              }}
            >
              Cancel
            </Button>
            <Button
              onClick={handleWithdraw}
              disabled={
                processing ||
                !withdrawAmount ||
                Number(withdrawAmount) > (selectedPlan?.current_amount || 0)
              }
              className="bg-[#000080] hover:bg-[#000060]"
            >
              {processing ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : null}
              Release to wallet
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
              Transaction history for this savings plan
            </DialogDescription>
          </DialogHeader>
          <ScrollArea className="max-h-[400px]">
            <div className="space-y-3 py-4">
              {selectedPlan?.savings_transactions &&
              selectedPlan.savings_transactions.length > 0 ? (
                selectedPlan.savings_transactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between p-3 bg-muted/50 rounded-lg"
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
                        Bal: {formatCurrency(tx.balance_after)}
                      </p>
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center py-8 text-muted-foreground">
                  <History className="h-8 w-8 mx-auto mb-2 opacity-50" />
                  <p>No transactions yet</p>
                </div>
              )}
            </div>
          </ScrollArea>
        </DialogContent>
      </Dialog>
    </div>
  );
}
